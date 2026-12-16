/**
 * Public header endpoints against the isolated *_test database.
 * Fixtures are clearly fake ("Test Store …", example.com) and dropped afterwards.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { createStore } from "@/features/stores/repository";
import { handleStoreSearch, handleStoresByLetter } from "@/features/navigation/public-api";
import { col } from "@/lib/db/collections";
import { checkIpRateLimit } from "@/lib/security/request-rate-limit";
import { freshTestDb, teardown } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await freshTestDb();
  await createStore(db, { name: "Test Store Alpha", slug: "test-store-alpha", websiteUrl: "https://alpha.example.com/", status: "published" });
  await createStore(db, { name: "Test Store Beta", slug: "test-store-beta", websiteUrl: "https://beta.example.com/", status: "published" });
  await createStore(db, { name: "Test Store Draft", slug: "test-store-draft", websiteUrl: "https://draft.example.com/", status: "draft" });
  await createStore(db, { name: "7 Test Store", slug: "seven-test-store", websiteUrl: "https://seven.example.com/", status: "published" });
});
afterAll(() => teardown(db));

const savedHops = process.env.TRUSTED_PROXY_HOPS;
afterEach(() => {
  vi.useRealTimers();
  if (savedHops === undefined) delete process.env.TRUSTED_PROXY_HOPS;
  else process.env.TRUSTED_PROXY_HOPS = savedHops;
});

const req = (path: string, headers: Record<string, string> = {}) => new Request(`http://localhost${path}`, { headers });

const MINUTE = 60_000;
/**
 * Start of a 60-second rate-limit window one hour AHEAD of the real clock.
 * Controlled times must not be in the past: the rate_limits TTL index deletes
 * records by the real clock once expiresAt (the window end) has passed, which
 * would reset a counter in the middle of a test.
 */
const futureWindowStart = () => (Math.floor(Date.now() / MINUTE) + 60) * MINUTE;

describe("GET /api/search/stores/", () => {
  it("returns published stores, prefix matches before word matches (D-065), public fields only, never cached", async () => {
    const res = await handleStoreSearch(db, req("/api/search/stores/?q=test%20store"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { query: string; results: Record<string, unknown>[] };
    expect(body.query).toBe("test store");
    // "7 Test Store" contains the query after its first word, so it ranks after the two prefix matches.
    expect(body.results.map((r) => r.slug)).toEqual(["test-store-alpha", "test-store-beta", "seven-test-store"]);
    for (const r of body.results) expect(Object.keys(r).sort()).toEqual(["domain", "name", "slug"]);
    expect(body.results.find((r) => r.slug === "test-store-alpha")?.domain).toBe("alpha.example.com");
  });

  it("matches on the domain label as well", async () => {
    const body = (await (await handleStoreSearch(db, req("/api/search/stores/?q=beta"))).json()) as { results: { slug: string }[] };
    expect(body.results.map((r) => r.slug)).toEqual(["test-store-beta"]);
  });

  it("returns an empty list for an empty or whitespace query without touching the database", async () => {
    const body = await (await handleStoreSearch(db, req("/api/search/stores/?q=%20%20"))).json();
    expect(body).toEqual({ query: "", results: [] });
  });

  it("truncates the query to 64 characters", async () => {
    const body = (await (await handleStoreSearch(db, req(`/api/search/stores/?q=${"a".repeat(200)}`))).json()) as { query: string };
    expect(body.query).toHaveLength(64);
  });

  it("treats regex characters literally", async () => {
    const res = await handleStoreSearch(db, req("/api/search/stores/?q=.*"));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { results: unknown[] }).results).toEqual([]);
  });

  it("does not create rate-limit records when no trusted proxy is configured", async () => {
    process.env.TRUSTED_PROXY_HOPS = "0";
    await handleStoreSearch(db, req("/api/search/stores/?q=test", { "x-forwarded-for": "203.0.113.9" }));
    expect(await col(db, "rate_limits").countDocuments({ _id: { $regex: "^search-" } })).toBe(0);
  });

  it("rate-limits per hashed client IP behind a trusted proxy, storing no raw IP", async () => {
    process.env.TRUSTED_PROXY_HOPS = "1";
    // Controlled time (D-049). The limiter uses fixed 60-second windows aligned to the
    // clock minute. Against a remote database the 61 sequential requests take ~20 s, so
    // with the real clock the run crossed a window boundary about one time in three and
    // the 61st request was correctly counted in a new window. Only Date is faked: the
    // MongoDB driver's timers and the network keep running normally.
    const windowStart = futureWindowStart();
    vi.useFakeTimers({ toFake: ["Date"], now: windowStart + 59 * 1000 });
    const headers = { "x-forwarded-for": "198.51.100.23" };
    let last: Response | undefined;
    for (let i = 0; i < 61; i++) last = await handleStoreSearch(db, req("/api/search/stores/?q=test", headers));
    expect(last?.status).toBe(429);
    expect(last?.headers.get("retry-after")).toBe("1");
    const docs = await col(db, "rate_limits").find({ _id: { $regex: "^search-" } }).toArray();
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ count: 61, expiresAt: new Date(windowStart + MINUTE) });
    expect(JSON.stringify(docs)).not.toContain("198.51.100.23");
    // Test-specific timeout (D-050): 61 sequential requests are 121 database round trips
    // (61 counter updates, 60 searches; the blocked request does not search). Against a
    // remote database that is ~17-20 s at 140-160 ms per round trip, and passed the 30 s
    // project default when latency rose above ~250 ms. 120 s allows ~1 s per round trip.
  }, 120_000);
});

describe("GET /api/nav/stores/", () => {
  it("lists published stores for a letter", async () => {
    const res = await handleStoresByLetter(db, req("/api/nav/stores/?letter=t"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { letter: string; results: { slug: string }[] };
    expect(body.letter).toBe("t");
    expect(body.results.map((r) => r.slug).sort()).toEqual(["test-store-alpha", "test-store-beta"]);
  });

  it("puts names that start with a digit under 0-9", async () => {
    const body = (await (await handleStoresByLetter(db, req("/api/nav/stores/?letter=0-9"))).json()) as { results: { slug: string }[] };
    expect(body.results.map((r) => r.slug)).toEqual(["seven-test-store"]);
  });

  it.each(["", "A", "aa", "%", "../", "0"])("rejects invalid letter %j with 400", async (letter) => {
    const res = await handleStoresByLetter(db, req(`/api/nav/stores/?letter=${encodeURIComponent(letter)}`));
    expect(res.status).toBe(400);
  });
});

/**
 * Regression tests for window boundaries (D-049). checkIpRateLimit takes the time
 * explicitly, so every boundary below is exact rather than dependent on when the
 * suite happens to run. Each test uses its own scope so records never collide.
 */
describe("per-IP rate limit: fixed-window boundaries", () => {
  const LIMIT = 60;
  const at = (ms: number) => new Date(ms);
  const docsFor = (scope: string) => col(db, "rate_limits").find({ _id: { $regex: `^${scope}-ip60:` } }).toArray();
  const hit = (scope: string, ip: string, now: Date) =>
    checkIpRateLimit(db, req("/api/search/stores/?q=test", { "x-forwarded-for": ip }), scope, LIMIT, 60, now);

  it("counts concurrent requests exactly up to the limit in the last millisecond of a window", async () => {
    process.env.TRUSTED_PROXY_HOPS = "1";
    const start = futureWindowStart();
    const last = at(start + MINUTE - 1);
    const results = await Promise.all(Array.from({ length: LIMIT + 5 }, () => hit("rlburst", "198.51.100.40", last)));
    expect(results.filter((r) => r.allowed)).toHaveLength(LIMIT);
    for (const r of results.filter((r) => !r.allowed)) expect(r).toEqual({ allowed: false, retryAt: at(start + MINUTE) });
    const docs = await docsFor("rlburst");
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ count: LIMIT + 5, expiresAt: at(start + MINUTE) });
  });

  it("starts a new count exactly at the window boundary, and not one millisecond before", async () => {
    process.env.TRUSTED_PROXY_HOPS = "1";
    const start = futureWindowStart();
    const ip = "198.51.100.41";
    await Promise.all(Array.from({ length: LIMIT }, () => hit("rledge", ip, at(start))));
    expect(await hit("rledge", ip, at(start + MINUTE - 1))).toEqual({ allowed: false, retryAt: at(start + MINUTE) });
    expect(await hit("rledge", ip, at(start + MINUTE))).toEqual({ allowed: true });
    const docs = (await docsFor("rledge")).sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());
    expect(docs.map((d) => [d.count, d.expiresAt.getTime()])).toEqual([[LIMIT + 1, start + MINUTE], [1, start + 2 * MINUTE]]);
  });

  it("gives one client the same identifier for the whole window, and separate clients separate counters", async () => {
    process.env.TRUSTED_PROXY_HOPS = "1";
    const start = futureWindowStart();
    await hit("rlsame", "198.51.100.42", at(start));
    await hit("rlsame", "198.51.100.42", at(start + MINUTE - 1));
    // The same client seen through the proxy with a forged left-most entry and a port.
    await hit("rlsame", "203.0.113.250, 198.51.100.42:5678", at(start + 30_000));
    await hit("rlsame", "198.51.100.43", at(start + 30_000));
    const docs = await docsFor("rlsame");
    expect(docs.map((d) => d.count).sort()).toEqual([1, 3]);
    expect(JSON.stringify(docs)).not.toMatch(/198\.51\.100|203\.0\.113/);
  });

  it("changes the daily HMAC purpose only at UTC midnight, which is also a window boundary", async () => {
    process.env.TRUSTED_PROXY_HOPS = "1";
    expect(86_400 % 60).toBe(0);
    const midnight = (Math.floor(Date.now() / 86_400_000) + 2) * 86_400_000;
    const ip = "198.51.100.44";
    await hit("rlday", ip, at(midnight - 2));
    await hit("rlday", ip, at(midnight - 1));
    await hit("rlday", ip, at(midnight));
    const docs = (await docsFor("rlday")).sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());
    expect(docs.map((d) => [d.count, d.expiresAt.getTime()])).toEqual([[2, midnight], [1, midnight + MINUTE]]);
    // Different day, different identifier: the hashes cannot be linked across days.
    const hash = (id: string) => id.split(":")[1];
    expect(hash(String(docs[0]._id))).not.toBe(hash(String(docs[1]._id)));
  });

  it("returns Retry-After as the seconds left in the window", async () => {
    process.env.TRUSTED_PROXY_HOPS = "1";
    const start = futureWindowStart();
    const headers = { "x-forwarded-for": "198.51.100.45" };
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    await Promise.all(Array.from({ length: LIMIT }, () => handleStoresByLetter(db, req("/api/nav/stores/?letter=t", headers))));
    const blocked = await handleStoresByLetter(db, req("/api/nav/stores/?letter=t", headers));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("60");
    expect(blocked.headers.get("cache-control")).toBe("no-store");
  });
});
