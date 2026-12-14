/**
 * Repository tests against the isolated *_test database.
 * Every record here is a clearly fake TEST FIXTURE ("Test Store …", example.com
 * domains). Fixtures exist only inside the test database and are dropped afterwards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ObjectId, type Db } from "mongodb";
import { createStore, findPublishedStoreBySlug, listPublishedStoresByBucket, searchPublishedStoresByPrefix } from "@/features/stores/repository";
import { createCoupon, DuplicateCouponError, findActiveCouponByOfferId, listActiveCouponsForStore } from "@/features/coupons/repository";
import { createCategory, listPublishedCategories } from "@/features/categories/repository";
import { addVerificationRecord, countCouponVotes, countEligibleFailedVotesSince, recordCouponVote } from "@/features/verification/repository";
import { needsManualRecheck } from "@/features/verification/rules";
import { getVerificationRules, saveVerificationRules } from "@/features/settings/repository";
import { recordClickEvent } from "@/features/clicks/repository";
import { appendAuditLog } from "@/features/admin/audit-repository";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { checkGuestVoteRateLimit, GUEST_VOTE_LIMITS } from "@/features/verification/vote-rate-limit";
import { couponVoterKey } from "@/lib/security/hashing";
import { col } from "@/lib/db/collections";
import { DEFAULT_VERIFICATION_RULES } from "@/features/verification/model";
import type { NewCoupon } from "@/features/coupons/repository";
import { freshTestDb, teardown } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await freshTestDb();
});
afterAll(() => teardown(db));

const couponInput = (storeId: ObjectId, extra: Partial<NewCoupon> = {}): NewCoupon => ({
  storeId,
  offerType: "percent",
  title: "TEST FIXTURE 20% off",
  discount: { unit: "percent", value: 20 },
  appliesTo: "storewide",
  stacking: "unknown",
  status: "published",
  source: "admin",
  ...extra,
});

describe("stores", () => {
  it("creates a store with derived fields and enforces unique slugs", async () => {
    const s = await createStore(db, { name: "Test Store Alpha", slug: "test-store-alpha", websiteUrl: "https://www.alpha.example.com/", status: "published", aliases: ["Alpha Shop"] });
    expect(s.domain).toBe("alpha.example.com");
    expect(s.directoryBucket).toBe("t");
    expect(s.searchKeys).toContain("alpha shop");
    expect(s.stats).toEqual({ activeCoupons: 0, verifiedCoupons: 0, activeDeals: 0, ratingCount: 0 });
    await expect(
      createStore(db, { name: "Dup", slug: "test-store-alpha", websiteUrl: "https://dup.example.com/", status: "draft" }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it("rejects unsafe website URLs before writing", async () => {
    await expect(createStore(db, { name: "Bad", slug: "bad", websiteUrl: "http://bad.example.com", status: "draft" })).rejects.toThrow();
    expect(await col(db, "stores").countDocuments({ slug: "bad" })).toBe(0);
  });

  it("finds only published stores, without internal fields", async () => {
    await createStore(db, { name: "Test Store Draft", slug: "test-store-draft", websiteUrl: "https://draft.example.com/", status: "draft" });
    expect(await findPublishedStoreBySlug(db, "test-store-draft")).toBeNull();
    const found = await findPublishedStoreBySlug(db, "test-store-alpha");
    expect(found?.name).toBe("Test Store Alpha");
    expect(found).not.toHaveProperty("searchKeys");
    expect(found).not.toHaveProperty("websiteUrl");
  });

  it("lists A–Z buckets with bounded page sizes", async () => {
    const page = await listPublishedStoresByBucket(db, "t", { limit: 10_000 });
    expect(page.map((s) => s.slug)).toEqual(["test-store-alpha"]);
  });

  it("prefix search is case-insensitive, matches aliases and domains, and treats regex characters literally", async () => {
    expect((await searchPublishedStoresByPrefix(db, "TEST store")).map((s) => s.slug)).toEqual(["test-store-alpha"]);
    expect((await searchPublishedStoresByPrefix(db, "alpha sh")).map((s) => s.slug)).toEqual(["test-store-alpha"]);
    expect((await searchPublishedStoresByPrefix(db, "alpha.example")).map((s) => s.slug)).toEqual(["test-store-alpha"]);
    expect(await searchPublishedStoresByPrefix(db, ".*")).toEqual([]);
    expect(await searchPublishedStoresByPrefix(db, "(")).toEqual([]);
    expect(await searchPublishedStoresByPrefix(db, "   ")).toEqual([]);
    expect(await searchPublishedStoresByPrefix(db, "test-store-draft")).toEqual([]);
  });
});

describe("categories", () => {
  it("supports one level of subcategories with unique slugs per parent", async () => {
    const parent = await createCategory(db, { name: "Test Category", slug: "test-category", status: "published", order: 1 });
    const child = await createCategory(db, { name: "Test Sub", slug: "test-sub", status: "published", order: 1, parentId: parent._id });
    await expect(createCategory(db, { name: "Too deep", slug: "deep", status: "published", order: 1, parentId: child._id })).rejects.toThrow(/children/);
    await expect(createCategory(db, { name: "Dup", slug: "test-category", status: "published", order: 2 })).rejects.toMatchObject({ code: 11000 });
    // The same slug under a different parent is allowed.
    await createCategory(db, { name: "Other sub", slug: "test-category", status: "published", order: 1, parentId: parent._id });
    expect((await listPublishedCategories(db)).map((c) => c.slug)).toEqual(["test-category"]);
    expect((await listPublishedCategories(db, parent._id)).length).toBe(2);
  });
});

describe("coupons", () => {
  let storeId: ObjectId;
  beforeAll(async () => {
    storeId = (await createStore(db, { name: "Test Store Coupons", slug: "test-store-coupons", websiteUrl: "https://coupons.example.com/", status: "published" }))._id;
  });

  it("creates coupons as unverified with a public offerId, and blocks duplicate live codes", async () => {
    const c = await createCoupon(db, couponInput(storeId, { code: "save20" }));
    expect(c.offerId).toMatch(/^[0-9A-Za-z]{12}$/);
    expect(c.codeNormalized).toBe("SAVE20");
    expect(c.verification.status).toBe("unverified");
    await expect(createCoupon(db, couponInput(storeId, { code: " SAVE20 " }))).rejects.toBeInstanceOf(DuplicateCouponError);
  });

  it("allows re-adding a code once the old coupon has expired", async () => {
    const past = new Date(Date.now() - 86_400_000);
    await createCoupon(db, couponInput(storeId, { code: "OLD10", startsAt: new Date(past.getTime() - 86_400_000), expiresAt: past }));
    await expect(createCoupon(db, couponInput(storeId, { code: "OLD10" }))).resolves.toBeDefined();
  });

  it("resolves only valid, active offer IDs", async () => {
    const live = await createCoupon(db, couponInput(storeId, { title: "TEST FIXTURE sale" }));
    const expired = await createCoupon(db, couponInput(storeId, { title: "TEST FIXTURE expired", expiresAt: new Date(Date.now() - 1000) }));
    const future = await createCoupon(db, couponInput(storeId, { title: "TEST FIXTURE future", startsAt: new Date(Date.now() + 86_400_000) }));
    const draft = await createCoupon(db, couponInput(storeId, { title: "TEST FIXTURE draft", status: "draft" }));
    expect((await findActiveCouponByOfferId(db, live.offerId))?._id.equals(live._id)).toBe(true);
    expect(await findActiveCouponByOfferId(db, expired.offerId)).toBeNull();
    expect(await findActiveCouponByOfferId(db, future.offerId)).toBeNull();
    expect(await findActiveCouponByOfferId(db, draft.offerId)).toBeNull();
    // NoSQL-injection shaped and malformed input never reaches a query.
    for (const bad of [{ $ne: null }, { $gt: "" }, "x", "", null, ["a"]]) {
      expect(await findActiveCouponByOfferId(db, bad)).toBeNull();
    }
  });

  it("store listings exclude expired coupons and never include codes", async () => {
    const list = await listActiveCouponsForStore(db, storeId, { limit: 1000 });
    expect(list.length).toBeGreaterThan(0);
    for (const c of list) {
      expect(c).not.toHaveProperty("code");
      expect(c).not.toHaveProperty("codeNormalized");
      expect(c.title).not.toMatch(/expired|future|draft/);
    }
  });
});

describe("verification records and votes are separate", () => {
  let storeId: ObjectId;
  let couponId: ObjectId;
  beforeAll(async () => {
    storeId = (await createStore(db, { name: "Test Store Verify", slug: "test-store-verify", websiteUrl: "https://verify.example.com/", status: "published" }))._id;
    couponId = (await createCoupon(db, couponInput(storeId, { code: "VERIFYME" })))._id;
  });

  it("votes never change the coupon's verification status", async () => {
    for (let i = 0; i < 5; i++) {
      await recordCouponVote(db, { couponId, voterKey: couponVoterKey({ anonymousSessionId: `worked-${i}` }, "t".repeat(40)), vote: "worked" });
    }
    const coupon = await col(db, "coupons").findOne({ _id: couponId });
    expect(coupon?.verification.status).toBe("unverified");
    expect(await countCouponVotes(db, couponId)).toEqual({ worked: 5, failed: 0 });
  });

  it("one vote per voter: repeat votes update instead of adding", async () => {
    const voterKey = couponVoterKey({ anonymousSessionId: "same-voter" }, "t".repeat(40));
    expect(await recordCouponVote(db, { couponId, voterKey, vote: "failed" })).toBe("created");
    expect(await recordCouponVote(db, { couponId, voterKey, vote: "failed" })).toBe("unchanged");
    expect(await recordCouponVote(db, { couponId, voterKey, vote: "worked" })).toBe("changed");
    expect(await col(db, "coupon_votes").countDocuments({ couponId, voterKey })).toBe(1);
    const results = await Promise.all(
      Array.from({ length: 5 }, () => recordCouponVote(db, { couponId, voterKey: couponVoterKey({ anonymousSessionId: "racer" }, "t".repeat(40)), vote: "failed" })),
    );
    expect(results.filter((r) => r === "created").length).toBe(1);
    expect(await col(db, "coupon_votes").countDocuments({ couponId, voterKey: couponVoterKey({ anonymousSessionId: "racer" }, "t".repeat(40)) })).toBe(1);
  });

  it("rejects malformed voter keys (e.g. raw IPs)", async () => {
    await expect(recordCouponVote(db, { couponId, voterKey: "203.0.113.9", vote: "worked" })).rejects.toThrow();
  });

  it("three eligible independent failed votes trigger a recheck; flagged votes do not count", async () => {
    const since = new Date(Date.now() - 1000);
    const failedNow = async (id: string) =>
      recordCouponVote(db, { couponId, voterKey: couponVoterKey({ anonymousSessionId: id }, "t".repeat(40)), vote: "failed" });
    const rules = await getVerificationRules(db);
    const before = await countEligibleFailedVotesSince(db, couponId, since);
    await failedNow("f-a");
    await failedNow("f-b");
    await col(db, "coupon_votes").updateMany({ voterKey: { $in: [couponVoterKey({ anonymousSessionId: "f-b" }, "t".repeat(40))] } }, { $set: { flagged: true } });
    const afterFlag = await countEligibleFailedVotesSince(db, couponId, since);
    expect(afterFlag).toBe(before + 1);
    await failedNow("f-c");
    await failedNow("f-d");
    const eligible = await countEligibleFailedVotesSince(db, couponId, since);
    expect(eligible).toBeGreaterThanOrEqual(3);
    expect(needsManualRecheck({ status: "unverified" }, eligible, rules)).toBe(true);
    // ...and the coupon is still not marked failed.
    expect((await col(db, "coupons").findOne({ _id: couponId }))?.verification.status).toBe("unverified");
  });

  it("trusted records set the status; unaccepted community evidence is ignored", async () => {
    const t0 = new Date(Date.now() - 3 * 3600_000);
    const pending = await addVerificationRecord(db, { couponId, storeId, source: "community_checkout", result: "success", evidenceStatus: "pending", verifiedAt: t0 });
    expect(pending.summary.status).toBe("unverified");
    const ok = await addVerificationRecord(db, { couponId, storeId, source: "admin", result: "success", evidenceStatus: "none", verifiedAt: new Date(t0.getTime() + 3600_000) });
    expect(ok.summary).toMatchObject({ status: "verified", successCount: 1, failureCount: 0 });
    const fail = await addVerificationRecord(db, { couponId, storeId, source: "merchant", result: "failure", evidenceStatus: "none", verifiedAt: new Date(t0.getTime() + 2 * 3600_000) });
    expect(fail.summary).toMatchObject({ status: "failed", successCount: 1, failureCount: 1 });
    const stored = await col(db, "coupons").findOne({ _id: couponId });
    expect(stored?.verification.status).toBe("failed");
  });
});

describe("settings", () => {
  it("returns approved defaults, saves valid edits and rejects invalid ones", async () => {
    expect(await getVerificationRules(db)).toEqual(DEFAULT_VERIFICATION_RULES);
    await saveVerificationRules(db, { staleAfterDays: 14, recheckFailedVoteThreshold: 4, minRecordsForSuccessRate: 10 });
    expect(await getVerificationRules(db)).toEqual({ staleAfterDays: 14, recheckFailedVoteThreshold: 4, minRecordsForSuccessRate: 10 });
    await expect(saveVerificationRules(db, { staleAfterDays: -1, recheckFailedVoteThreshold: 4, minRecordsForSuccessRate: 10 })).rejects.toThrow();
    await saveVerificationRules(db, DEFAULT_VERIFICATION_RULES);
  });
  it("falls back to defaults when the stored document is corrupt", async () => {
    await col(db, "settings").updateOne({ _id: "verification_rules" }, { $set: { value: { staleAfterDays: "thirty" } } });
    expect(await getVerificationRules(db)).toEqual(DEFAULT_VERIFICATION_RULES);
    await saveVerificationRules(db, DEFAULT_VERIFICATION_RULES);
  });
});

/**
 * Rate-limit tests use times AHEAD of the real clock (D-050). The rate_limits TTL
 * index deletes records by the real clock once expiresAt has passed, and on Atlas
 * it did so 2.6 s after insertion in a measured run. With fixed past dates, a
 * counter could be deleted in the middle of a test and restart from 1. Hour-aligned,
 * so the offsets inside a window stay readable (hourAhead(n) + 10 s = "hh:00:10").
 */
const HOUR = 3_600_000;
const hourAhead = (n: number) => (Math.floor(Date.now() / HOUR) + n) * HOUR;

describe("clicks, audit logs and rate limits", () => {
  it("records a click without personal data", async () => {
    const id = await recordClickEvent(db, { type: "coupon_reveal", storeId: new ObjectId(), destinationKind: "store_url" });
    const doc = await col(db, "click_events").findOne({ _id: id });
    expect(Object.keys(doc!).sort()).toEqual(["_id", "createdAt", "destinationKind", "storeId", "type"]);
  });

  it("appends audit logs", async () => {
    const id = await appendAuditLog(db, { actorId: "test-admin", action: "settings.update", entity: "settings", entityId: "verification_rules", after: { staleAfterDays: 30 } });
    expect(await col(db, "audit_logs").countDocuments({ _id: id })).toBe(1);
  });

  it("allows up to the limit within a window, then blocks; concurrent hits are counted exactly", async () => {
    const hour = hourAhead(2);
    const now = new Date(hour + 5_000);
    const key = "vote:test_session_hash";
    const results = await Promise.all(Array.from({ length: 7 }, () => hitRateLimit(db, { key, limit: 5, windowSeconds: 60 }, now)));
    expect(results.filter((r) => r.allowed).length).toBe(5);
    expect(Math.max(...results.map((r) => r.count))).toBe(7);
    const nextWindow = await hitRateLimit(db, { key, limit: 5, windowSeconds: 60 }, new Date(hour + 65_000));
    expect(nextWindow).toMatchObject({ allowed: true, count: 1 });
  });

  it("rejects keys that look like raw identifiers", async () => {
    await expect(hitRateLimit(db, { key: "203.0.113.9", limit: 5, windowSeconds: 60 })).rejects.toThrow(/key format/);
  });

  it("ignores a record whose expiresAt has passed even if TTL has not deleted it yet", async () => {
    // `now` is ahead of the real clock, so the record below is expired relative to `now`
    // but not yet by the real clock, and TTL cannot delete it during the test.
    const now = new Date(hourAhead(3) + 30_000);
    const key = "vote:stale_record_hash";
    const windowStart = Math.floor(now.getTime() / 60_000) * 60_000;
    // Simulates a record TTL has not removed yet, with an expiry already in the past.
    await col(db, "rate_limits").insertOne({ _id: `${key}:${windowStart}`, count: 99, expiresAt: new Date(now.getTime() - 1000) });
    const r = await hitRateLimit(db, { key, limit: 5, windowSeconds: 60 }, now);
    expect(r).toMatchObject({ allowed: true, count: 1 });
    const stored = await col(db, "rate_limits").findOne({ _id: `${key}:${windowStart}` });
    expect(stored).toMatchObject({ count: 1, expiresAt: new Date(windowStart + 60_000) });
  });
});

describe("guest vote rate limiting (D-023)", () => {
  const secret = "integration-test-secret-0123456789abcdef";
  const ip = "203.0.113.77";

  it("refuses requests without an anonymous session", async () => {
    expect(await checkGuestVoteRateLimit(db, { clientIp: ip }, new Date(), secret)).toEqual({ allowed: false, reason: "no_identity" });
  });

  it("blocks a session after the per-minute limit and stores no raw identifiers", async () => {
    const hour = hourAhead(4);
    const now = new Date(hour + 10_000);
    const limit = GUEST_VOTE_LIMITS.session[0].limit;
    for (let i = 0; i < limit; i++) {
      expect(await checkGuestVoteRateLimit(db, { anonymousSessionId: "sess-A-raw-value", clientIp: ip }, now, secret)).toEqual({ allowed: true });
    }
    const blocked = await checkGuestVoteRateLimit(db, { anonymousSessionId: "sess-A-raw-value", clientIp: ip }, now, secret);
    expect(blocked).toMatchObject({ allowed: false, reason: "rate_limited" });
    if (!blocked.allowed) expect(blocked.retryAt).toEqual(new Date(hour + 60_000));

    const docs = await col(db, "rate_limits").find({ _id: { $regex: "^vote-" } }).toArray();
    expect(docs.length).toBeGreaterThan(0);
    for (const d of docs) {
      expect(d._id).not.toContain(ip);
      expect(d._id).not.toContain("sess-A-raw-value");
      expect(d.expiresAt.getTime() - now.getTime()).toBeLessThanOrEqual(86_400_000);
    }
  });

  it("limits by IP across sessions (cookie clearing does not bypass it)", async () => {
    const now = new Date(hourAhead(5) + 10_000);
    const ipLimit = GUEST_VOTE_LIMITS.ip[0].limit;
    const sessionLimit = GUEST_VOTE_LIMITS.session[0].limit;
    let allowed = 0;
    for (let i = 0; i < ipLimit + 5; i++) {
      // A fresh session each time; stays under the per-session limit.
      const r = await checkGuestVoteRateLimit(db, { anonymousSessionId: `fresh-${Math.floor(i / sessionLimit)}-${i}`, clientIp: "198.51.100.5" }, now, secret);
      if (r.allowed) allowed++;
    }
    expect(allowed).toBe(ipLimit);
    // A different IP is unaffected.
    expect(await checkGuestVoteRateLimit(db, { anonymousSessionId: "other", clientIp: "198.51.100.6" }, now, secret)).toEqual({ allowed: true });
  });

  it("applies only session limits when no trusted client IP is available", async () => {
    const now = new Date("2026-12-12T16:00:10Z");
    for (let i = 0; i < GUEST_VOTE_LIMITS.ip[0].limit + 1; i++) {
      expect(await checkGuestVoteRateLimit(db, { anonymousSessionId: `no-ip-${i}` }, now, secret)).toEqual({ allowed: true });
    }
  });
});
