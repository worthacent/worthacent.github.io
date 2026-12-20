/**
 * Phase 8B (D-078): merchants, categories, coupons and deals in the admin.
 * The real Server Actions run against the isolated worthacent_test database
 * with real Better Auth sessions (TEST FIXTURE accounts, records and domains
 * only); `next/headers` is a request double, as in admin-guards.test.ts.
 */
import { ObjectId, type Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const req = vi.hoisted(() => ({ headers: new Headers(), jar: new Map<string, string>() }));

vi.mock("next/headers", () => ({
  headers: async () => req.headers,
  cookies: async () => ({
    get: (name: string) => (req.jar.has(name) ? { name, value: req.jar.get(name)! } : undefined),
    getAll: () => [...req.jar].map(([name, value]) => ({ name, value })),
    has: (name: string) => req.jar.has(name),
    set: () => undefined,
    delete: (name: string) => req.jar.delete(name),
    toString: () => [...req.jar].map(([k, v]) => `${k}=${v}`).join("; "),
  }),
}));
const tags = vi.hoisted(() => ({ updated: [] as string[] }));
vi.mock("next/cache", async (orig) => ({ ...(await orig<object>()), updateTag: (t: string) => tags.updated.push(t), revalidateTag: vi.fn() }));

import { col } from "@/lib/db/collections";
import { getAuth, resetAuthForTests } from "@/lib/auth/auth";
import { resetReadinessForTests } from "@/lib/auth/readiness";
import type { Role } from "@/lib/auth/roles";
import { clearOutbox, listOutbox } from "@/lib/email/outbox";
import { resetAccountEnvCacheForTests } from "@/lib/env";
import { dateToLocalInput, localInputToDate } from "@/lib/time/zoned";
import { mergeStoreAction, moveCategoryAction, saveCategoryAction, saveCouponAction, saveDealAction, saveStoreAction } from "@/features/admin/catalog/actions";
import { ADMIN_DENIED } from "@/features/admin/guard";
import { createCategory } from "@/features/categories/repository";
import { createCoupon } from "@/features/coupons/repository";
import { createStore } from "@/features/stores/repository";
import { freshTestDb, teardown } from "./helpers";

let db: Db;
const PASSWORD = "correct horse battery staple";
const ORIGIN = "http://127.0.0.1:3999";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0";

type Account = { email: string; cookie: string; id: ObjectId };
const acc: Record<"member" | "moderator" | "editor", Account> = {} as never;

function cookiesFrom(res: { headers: Headers }): string {
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !/=$/.test(c)).join("; ");
}

function as(account: Account | null, origin: string | null = ORIGIN): void {
  req.headers = new Headers({ "user-agent": UA, ...(origin ? { origin } : {}), ...(account ? { cookie: account.cookie } : {}) });
  req.jar = new Map((account?.cookie ?? "").split("; ").filter(Boolean).map((c) => [c.slice(0, c.indexOf("=")), c.slice(c.indexOf("=") + 1)] as [string, string]));
}

function form(values: Record<string, string | string[]>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
}

/** Runs an action; a redirect() is returned as "redirect:<path>". */
async function run(action: (p: never, f: FormData) => Promise<unknown>, values: Record<string, string | string[]>): Promise<{ redirect?: string; state?: { status: string; message?: string; fieldErrors?: Record<string, string> } }> {
  try {
    return { state: (await action({ status: "idle" } as never, form(values))) as never };
  } catch (err) {
    const digest = String((err as { digest?: unknown }).digest ?? "");
    if (digest.startsWith("NEXT_REDIRECT")) return { redirect: digest.split(";")[2] };
    throw err;
  }
}

async function makeAccount(label: string, role: Role): Promise<Account> {
  const email = `catalog-${label}@test.example`;
  const auth = await getAuth();
  clearOutbox();
  await auth.api.signUpEmail({ body: { name: `Catalog ${label}`, email, password: PASSWORD }, headers: new Headers({ origin: ORIGIN, "user-agent": UA }) });
  const link = listOutbox().find((m) => m.to === email && m.kind === "verify-email")!.actionUrl!;
  await auth.api.verifyEmail({ query: { token: new URLSearchParams(new URL(link).hash.slice(1)).get("token")! }, headers: new Headers({ origin: ORIGIN }) });
  const user = await col(db, "users").findOneAndUpdate({ email }, { $set: { role } }, { returnDocument: "after" });
  const res = await auth.api.signInEmail({ body: { email, password: PASSWORD }, headers: new Headers({ origin: ORIGIN, "user-agent": UA }), returnHeaders: true });
  return { email, cookie: cookiesFrom(res), id: user!._id };
}

const version = (d: Date) => d.toISOString();
const future = (days: number) => dateToLocalInput(new Date(Date.now() + days * 86_400_000));

beforeAll(async () => {
  resetAccountEnvCacheForTests();
  resetAuthForTests();
  resetReadinessForTests();
  db = await freshTestDb();
  acc.member = await makeAccount("member", "user");
  acc.moderator = await makeAccount("moderator", "moderator");
  acc.editor = await makeAccount("editor", "editor");
}, 120_000);

afterAll(async () => {
  await teardown(db);
});

beforeEach(() => {
  tags.updated = [];
});

const STORE = { name: "TEST FIXTURE Alpha", slug: "", website_url: "https://www.alpha-fixture.example/", status: "published", aliases: "Alpha Co\nAlpha Shop", description: "TEST FIXTURE" };

describe("who may write the catalog", () => {
  it("refuses members, moderators, guests and forged Origins, with nothing written", async () => {
    for (const [who, origin] of [[acc.member, ORIGIN], [acc.moderator, ORIGIN], [null, ORIGIN], [acc.editor, "https://attacker.example"]] as const) {
      as(who, origin);
      const r = await run(saveStoreAction, { ...STORE, name: "TEST FIXTURE Refused" });
      expect(r.redirect).toBeUndefined();
      expect(r.state?.status).toBe("error");
    }
    as(acc.moderator);
    expect((await run(saveStoreAction, STORE)).state).toEqual(ADMIN_DENIED);
    expect(await col(db, "stores").countDocuments({ name: "TEST FIXTURE Refused" })).toBe(0);
  });
});

describe("merchants", () => {
  it("creates a store with derived fields computed on the server, audited, and refreshes the public caches", async () => {
    as(acc.editor);
    const r = await run(saveStoreAction, { ...STORE, searchKeys: "injected", stats: "injected", domain: "evil.example" });
    expect(r.redirect).toMatch(/^\/admin\/stores\/[0-9A-Za-z]{12}\/\?saved=created$/);
    const s = (await col(db, "stores").findOne({ slug: "test-fixture-alpha" }))!;
    expect(s.domain).toBe("alpha-fixture.example");
    expect(s.aliases).toEqual(["Alpha Co", "Alpha Shop"]);
    expect(s.directoryBucket).toBe("t");
    expect(s.stats.activeCoupons).toBe(0);
    const audit = await col(db, "audit_logs").findOne({ action: "store.create", entityId: s.publicId });
    expect(audit?.actorId).toEqual(acc.editor.id);
    expect(tags.updated).toEqual(expect.arrayContaining(["stores", "home", "store:test-fixture-alpha"]));
  });

  it("returns field errors with the import's rules (unsafe URL, duplicate slug, bad SEO length)", async () => {
    as(acc.editor);
    const bad = await run(saveStoreAction, { ...STORE, name: "TEST FIXTURE Beta", website_url: "http://127.0.0.1/admin", seo_title: "x".repeat(71) });
    expect(Object.keys(bad.state?.fieldErrors ?? {})).toEqual(expect.arrayContaining(["website_url", "seo_title"]));
    const dupe = await run(saveStoreAction, { ...STORE, name: "TEST FIXTURE Beta", slug: "test-fixture-alpha", website_url: "https://www.beta-fixture.example/" });
    expect(dupe.state?.fieldErrors?.slug).toMatch(/already used/);
    const domain = await run(saveStoreAction, { ...STORE, name: "TEST FIXTURE Beta", website_url: "https://alpha-fixture.example/other" });
    expect(domain.state?.fieldErrors?.website_url).toMatch(/Merge/);
  });

  it("refuses a save over a newer change (optimistic concurrency) and writes nothing", async () => {
    as(acc.editor);
    const s = (await col(db, "stores").findOne({ slug: "test-fixture-alpha" }))!;
    const stale = new Date(s.updatedAt.getTime() - 1000);
    const r = await run(saveStoreAction, { ...STORE, id: s.publicId, updated_at: version(stale), description: "changed" });
    expect(r.state?.message).toMatch(/Someone else changed this record/);
    expect((await col(db, "stores").findOne({ _id: s._id }))!.description).toBe("TEST FIXTURE");
  });

  it("a slug change on a published store leaves a 301; chains are flattened and a reverted slug never loops", async () => {
    as(acc.editor);
    const save = async (slug: string) => {
      const s = (await col(db, "stores").findOne({ name: "TEST FIXTURE Alpha" }))!;
      return run(saveStoreAction, { ...STORE, id: s.publicId, updated_at: version(s.updatedAt), slug });
    };
    expect((await save("test-fixture-alpha-2")).redirect).toMatch(/saved=updated/);
    expect(await col(db, "redirects").findOne({ fromPath: "/store/test-fixture-alpha/" })).toMatchObject({ toPath: "/store/test-fixture-alpha-2/", statusCode: 301, active: true });
    await save("test-fixture-alpha-3");
    const active = await col(db, "redirects").find({ active: true }).toArray();
    expect(Object.fromEntries(active.map((r) => [r.fromPath, r.toPath]))).toEqual({
      "/store/test-fixture-alpha/": "/store/test-fixture-alpha-3/",
      "/store/test-fixture-alpha-2/": "/store/test-fixture-alpha-3/",
    });
    await save("test-fixture-alpha");
    const after = await col(db, "redirects").find({ active: true }).toArray();
    expect(after.some((r) => r.fromPath === "/store/test-fixture-alpha/")).toBe(false);
    expect(after.every((r) => r.toPath === "/store/test-fixture-alpha/")).toBe(true);
    const audit = await col(db, "audit_logs").find({ action: "store.update" }).sort({ createdAt: -1 }).limit(1).next();
    expect(audit?.before).toMatchObject({ slug: "test-fixture-alpha-3" });
    expect(audit?.after).toEqual({ slug: "test-fixture-alpha" });
  });
});

describe("store merge", () => {
  let keep: Awaited<ReturnType<typeof createStore>>;
  let dupe: Awaited<ReturnType<typeof createStore>>;

  beforeAll(async () => {
    keep = await createStore(db, { name: "TEST FIXTURE Keep", slug: "test-fixture-keep", websiteUrl: "https://www.keep-fixture.example/", status: "published", categoryIds: [] });
    dupe = await createStore(db, { name: "TEST FIXTURE Keep Duplicate", slug: "test-fixture-keep-dupe", websiteUrl: "https://www.keep-dupe-fixture.example/", status: "published", categoryIds: [] });
    const base = { offerType: "percent" as const, discount: { unit: "percent" as const, value: 10 }, appliesTo: "unknown" as const, stacking: "unknown" as const, status: "published" as const, source: "admin" as const };
    await createCoupon(db, { ...base, storeId: dupe._id, title: "TEST FIXTURE dupe-only", code: "DUPEONLY" });
    await createCoupon(db, { ...base, storeId: dupe._id, title: "TEST FIXTURE same code", code: "SAMECODE" });
    await createCoupon(db, { ...base, storeId: keep._id, title: "TEST FIXTURE same code", code: "same code" });
    const now = new Date();
    const review = (storeId: ObjectId, userId: ObjectId) => ({ _id: new ObjectId(), storeId, userId, rating: 4, title: "TEST FIXTURE", body: "TEST FIXTURE review", status: "approved" as const, reportCount: 0, createdAt: now, updatedAt: now });
    await col(db, "reviews").insertMany([review(dupe._id, acc.member.id), review(keep._id, acc.member.id), review(dupe._id, acc.moderator.id)]);
    await col(db, "saved_items").insertOne({ _id: new ObjectId(), userId: acc.member.id, kind: "store", targetId: dupe._id, createdAt: now });
  });

  const merge = async (extra: Record<string, string>) => {
    const s = (await col(db, "stores").findOne({ _id: dupe._id }))!;
    return run(mergeStoreAction, { id: s.publicId, updated_at: version(s.updatedAt), target: keep.publicId, confirm: "MERGE", ...extra });
  };

  it("needs the typed confirmation and the correct password", async () => {
    as(acc.editor);
    expect((await merge({ confirm: "merge", password: PASSWORD })).state?.fieldErrors?.confirm).toBeDefined();
    expect((await merge({ password: "wrong password here" })).state?.fieldErrors?.password).toMatch(/incorrect/);
    expect((await col(db, "stores").findOne({ _id: dupe._id }))!.status).toBe("published");
  });

  it("is refused while both stores have a live coupon with the same code (codes never shown)", async () => {
    as(acc.editor);
    const r = await merge({ password: PASSWORD });
    expect(r.state?.message).toMatch(/same code/);
    expect(r.state?.message).not.toMatch(/SAMECODE/i);
    expect(await col(db, "coupons").countDocuments({ storeId: dupe._id })).toBe(2);
  });

  it("moves offers, reviews and saved stores, disables the duplicate, redirects it and audits once", async () => {
    await col(db, "coupons").updateOne({ storeId: dupe._id, code: "SAMECODE" }, { $set: { status: "disabled" } });
    as(acc.editor);
    const r = await merge({ password: PASSWORD });
    expect(r.redirect).toBe(`/admin/stores/${keep.publicId}/?saved=merged`);
    expect(await col(db, "coupons").countDocuments({ storeId: dupe._id })).toBe(0);
    expect(await col(db, "coupons").countDocuments({ storeId: keep._id })).toBe(3);
    // The member already reviewed the store that stays: that review stays (hidden) with the duplicate.
    expect(await col(db, "reviews").countDocuments({ storeId: dupe._id })).toBe(1);
    expect(await col(db, "reviews").countDocuments({ storeId: keep._id })).toBe(2);
    expect(await col(db, "saved_items").countDocuments({ targetId: keep._id })).toBe(1);
    const [k, d] = await Promise.all([col(db, "stores").findOne({ _id: keep._id }), col(db, "stores").findOne({ _id: dupe._id })]);
    expect(d!.status).toBe("disabled");
    expect(k!.aliases).toContain("TEST FIXTURE Keep Duplicate");
    expect(k!.stats.activeCoupons).toBe(2);
    expect(await col(db, "redirects").findOne({ fromPath: "/store/test-fixture-keep-dupe/" })).toMatchObject({ toPath: "/store/test-fixture-keep/", active: true });
    const audits = await col(db, "audit_logs").find({ action: "store.merge" }).toArray();
    expect(audits).toHaveLength(1);
    expect(JSON.stringify(audits[0])).not.toMatch(/SAMECODE|DUPEONLY|correct horse/i);
  });
});

describe("categories", () => {
  it("creates top-level and subcategories, refuses a third level and unknown icons", async () => {
    as(acc.editor);
    const top = await run(saveCategoryAction, { name: "TEST FIXTURE Top", status: "published", order: "", icon: "laptop" });
    expect(top.redirect).toMatch(/saved=created/);
    const t = (await col(db, "categories").findOne({ slug: "test-fixture-top" }))!;
    expect(t.icon).toBe("laptop");
    const sub = await run(saveCategoryAction, { name: "TEST FIXTURE Sub", status: "published", parent: t._id.toHexString() });
    expect(sub.redirect).toMatch(/saved=created/);
    const s = (await col(db, "categories").findOne({ slug: "test-fixture-sub" }))!;
    const third = await run(saveCategoryAction, { name: "TEST FIXTURE Third", status: "draft", parent: s._id.toHexString() });
    expect(third.state?.fieldErrors?.parent).toMatch(/top-level/);
    const icon = await run(saveCategoryAction, { name: "TEST FIXTURE Icon", status: "draft", icon: "<script>" });
    expect(icon.state?.fieldErrors?.icon).toBeDefined();
    const loop = await run(saveCategoryAction, { id: t._id.toHexString(), updated_at: version(t.updatedAt), name: t.name, slug: t.slug, status: "published", parent: s._id.toHexString() });
    expect(loop.state?.fieldErrors?.parent).toBeDefined();
  });

  it("moves a category among its siblings with the up and down buttons", async () => {
    const now = new Date();
    for (const [i, name] of ["A", "B", "C"].entries()) await createCategory(db, { name: `TEST FIXTURE Order ${name}`, slug: `test-fixture-order-${i}`, status: "draft", order: 5 }, now);
    as(acc.editor);
    const three = (await col(db, "categories").findOne({ slug: "test-fixture-order-2" }))!;
    const r = await run(moveCategoryAction, { id: three._id.toHexString(), direction: "up" });
    expect(r.state).toMatchObject({ status: "success" });
    const order = await col(db, "categories").find({ parentId: { $exists: false }, slug: /^test-fixture-order-/ }).sort({ order: 1 }).toArray();
    expect(order.map((c) => c.slug)).toEqual(["test-fixture-order-0", "test-fixture-order-2", "test-fixture-order-1"]);
    as(acc.moderator);
    expect((await run(moveCategoryAction, { id: three._id.toHexString(), direction: "up" })).state).toEqual(ADMIN_DENIED);
  });
});

describe("coupons", () => {
  const COUPON = { store_slug: "test-fixture-keep", title: "TEST FIXTURE 20% off", offer_type: "percent", discount_percent: "20", status: "published", applies_to: "unknown", stacking: "unknown" };

  it("creates an unverified coupon; posted verification fields are ignored; the code is never audited", async () => {
    as(acc.editor);
    const r = await run(saveCouponAction, { ...COUPON, code: "fixture20", expires_at: future(30), featured: "true", staff_pick: "true", occasions: ["black-friday"], audiences: ["student"], verification: "verified" });
    expect(r.redirect).toMatch(/saved=created/);
    const c = (await col(db, "coupons").findOne({ title: "TEST FIXTURE 20% off" }))!;
    expect(c).toMatchObject({ code: "fixture20", codeNormalized: "FIXTURE20", staffPick: true, featured: true, occasions: ["black-friday"], audiences: ["student"], source: "admin" });
    expect(c.verification.status).toBe("unverified");
    expect(c.createdBy).toEqual(acc.editor.id);
    const audit = await col(db, "audit_logs").findOne({ action: "coupon.create", entityId: c.offerId });
    expect(JSON.stringify(audit)).not.toMatch(/fixture20/i);
    expect(tags.updated).toEqual(expect.arrayContaining(["coupons", "store:test-fixture-keep"]));
  });

  it("refuses a second live coupon with the same code at the same store", async () => {
    as(acc.editor);
    const r = await run(saveCouponAction, { ...COUPON, title: "TEST FIXTURE copy", code: " FIXTURE 20 " });
    expect(r.state?.fieldErrors?.code).toMatch(/already used/);
  });

  it("reads dates in Eastern time, rejects a new past expiry, but lets an already expired coupon be edited", async () => {
    as(acc.editor);
    const past = await run(saveCouponAction, { ...COUPON, title: "TEST FIXTURE past", expires_at: "2020-01-01T10:00" });
    expect(past.state?.fieldErrors?.expires_at).toMatch(/past/);
    const expiredAt = new Date(Date.now() - 86_400_000);
    const doc = await createCoupon(db, { storeId: (await col(db, "stores").findOne({ slug: "test-fixture-keep" }))!._id, title: "TEST FIXTURE expired", offerType: "sale", appliesTo: "unknown", stacking: "unknown", status: "published", source: "admin", expiresAt: expiredAt });
    const edit = await run(saveCouponAction, { ...COUPON, id: doc.offerId, updated_at: version(doc.updatedAt), offer_type: "sale", discount_percent: "", title: "TEST FIXTURE expired", status: "disabled", expires_at: dateToLocalInput(expiredAt) });
    expect(edit.redirect).toMatch(/saved=updated/);
    const after = (await col(db, "coupons").findOne({ _id: doc._id }))!;
    expect(after.status).toBe("disabled");
    expect(after.expiresAt).toEqual(expiredAt);
  });

  it("converts the site's wall-clock time across daylight saving", () => {
    expect(localInputToDate("2026-07-04T12:00")!.toISOString()).toBe("2026-07-04T16:00:00.000Z");
    expect(localInputToDate("2026-12-25T12:00")!.toISOString()).toBe("2026-12-25T17:00:00.000Z");
    expect(localInputToDate("2026-03-08T02:30")).toBeNull(); // does not exist (spring forward)
    expect(localInputToDate("2026-13-01T00:00")).toBeNull();
  });
});

describe("deals", () => {
  const DEAL = { store_slug: "test-fixture-keep", title: "TEST FIXTURE Deal", product_name: "TEST FIXTURE Product", destination_url: "https://www.keep-fixture.example/p/1", status: "published" };

  it("computes the percentage from the prices and ignores a posted percentage", async () => {
    as(acc.editor);
    const r = await run(saveDealAction, { ...DEAL, price_original: "100", price_sale: "79.99", discountPercent: "90", labels: ["Hot"] });
    expect(r.redirect).toMatch(/saved=created/);
    const d = (await col(db, "deals").findOne({ title: "TEST FIXTURE Deal" }))!;
    expect(d.discountPercent).toBe(20);
    expect(d.price).toEqual({ currency: "USD", originalMinor: 10_000, saleMinor: 7_999 });
    expect(d.labels).toEqual(["Hot"]);
  });

  it("refuses images on hosts that are not approved and a sale price above the original", async () => {
    as(acc.editor);
    const r = await run(saveDealAction, { ...DEAL, title: "TEST FIXTURE Deal 2", image_url: "https://images.competitor.example/p.jpg", image_alt: "A product", price_original: "10", price_sale: "20" });
    expect(Object.keys(r.state?.fieldErrors ?? {})).toEqual(expect.arrayContaining(["image_url", "price_sale"]));
  });

  it("a slug change on a published deal leaves a 301 redirect", async () => {
    as(acc.editor);
    const d = (await col(db, "deals").findOne({ title: "TEST FIXTURE Deal" }))!;
    const r = await run(saveDealAction, { ...DEAL, id: d.publicId, updated_at: version(d.updatedAt), slug: "test-fixture-renamed-deal", price_original: "100", price_sale: "79.99" });
    expect(r.redirect).toMatch(/saved=updated/);
    expect(await col(db, "redirects").findOne({ fromPath: `/deal/${d.slug}/` })).toMatchObject({ toPath: "/deal/test-fixture-renamed-deal/", active: true });
  });
});
