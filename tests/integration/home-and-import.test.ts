/**
 * Phase 3: homepage queries and the import tool, against the isolated *_test
 * database. Every record here is a clearly fake TEST FIXTURE ("Test Store …",
 * .example domains) that exists only in the test database and is dropped afterwards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db, ObjectId } from "mongodb";
import { col } from "@/lib/db/collections";
import { createStore } from "@/features/stores/repository";
import { createCategory } from "@/features/categories/repository";
import { createCoupon, type NewCoupon } from "@/features/coupons/repository";
import { createDeal } from "@/features/deals/repository";
import { addVerificationRecord } from "@/features/verification/repository";
import { recomputeStoreStats } from "@/features/stores/stats";
import { loadHomeData } from "@/features/home/queries";
import { selectHomeView } from "@/features/home/view";
import { DEFAULT_HOMEPAGE_SETTINGS, getHomepageSettings, HOMEPAGE_SETTINGS_KEY } from "@/features/home/settings";
import { loadImportText } from "@/features/import/load";
import { applyImport, planImport, type ImportInput } from "@/features/import/service";
import { freshTestDb, teardown } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await freshTestDb();
});
afterAll(() => teardown(db));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const viewOpts = (now: Date) => ({ now, howWeVerifyApproved: false, azDirectoryAvailable: false });

async function store(slug: string, status: "published" | "draft" = "published") {
  return createStore(db, { name: `Test Store ${slug}`, slug, websiteUrl: `https://${slug}.example/`, status });
}
function coupon(storeId: ObjectId, extra: Partial<NewCoupon> = {}): NewCoupon {
  return {
    storeId,
    offerType: "percent",
    title: "TEST FIXTURE 20% off",
    discount: { unit: "percent", value: 20 },
    appliesTo: "storewide",
    stacking: "unknown",
    status: "published",
    source: "admin",
    ...extra,
  };
}

describe("homepage queries", () => {
  it("returns no sections for an empty database (production state)", async () => {
    const now = new Date();
    const data = await loadHomeData(db, now);
    expect(data).toMatchObject({ chips: [], activity: [], popularStores: [], bestCoupons: [], categories: [], hottestPicks: [], latestDeals: [], reviews: [], guides: [] });
    const v = selectHomeView(data, viewOpts(now));
    expect([v.chips, v.activity, v.stats, v.popularStores, v.bestCoupons, v.categories, v.hottestPicks, v.latestDeals, v.reviews]).toEqual(Array(9).fill(null));
  });

  it("shows only published, live, trusted-verified data and never sends coupon codes", async () => {
    const now = new Date();
    const a = await store("home-a");
    const b = await store("home-b");
    const hidden = await store("home-draft", "draft");

    const verified = await createCoupon(db, coupon(a._id, { code: "TESTFIXTURECODE1" }), new Date(now.getTime() - 2 * HOUR));
    await addVerificationRecord(db, { couponId: verified._id, storeId: a._id, source: "admin", result: "success", evidenceStatus: "none", verifiedAt: new Date(now.getTime() - HOUR) }, now);
    const pendingOnly = await createCoupon(db, coupon(b._id, { code: "TESTFIXTURECODE2" }), new Date(now.getTime() - 2 * HOUR));
    await addVerificationRecord(db, { couponId: pendingOnly._id, storeId: b._id, source: "community_checkout", result: "success", evidenceStatus: "pending", verifiedAt: new Date(now.getTime() - HOUR) }, now);
    const onDraftStore = await createCoupon(db, coupon(hidden._id), new Date(now.getTime() - 2 * HOUR));
    await addVerificationRecord(db, { couponId: onDraftStore._id, storeId: hidden._id, source: "admin", result: "success", evidenceStatus: "none", verifiedAt: new Date(now.getTime() - HOUR) }, now);
    await createCoupon(db, coupon(a._id, { title: "TEST FIXTURE expired", expiresAt: new Date(now.getTime() - 1000) }), new Date(now.getTime() - 3 * DAY));
    await createCoupon(db, coupon(a._id, { title: "TEST FIXTURE draft", status: "draft" }), new Date(now.getTime() - HOUR));

    const data = await loadHomeData(db, now);
    const json = JSON.stringify(data);
    expect(json).not.toContain("TESTFIXTURECODE");
    expect(json).not.toContain("Test Store home-draft");
    expect(json).not.toContain("TEST FIXTURE expired");
    expect(json).not.toContain("TEST FIXTURE draft");

    expect(data.bestCoupons.map((c) => c.offerId)).toEqual([verified.offerId]);
    expect(data.bestCoupons[0]).toMatchObject({ hasCode: true, pinned: false });
    expect(data.bestCoupons[0]).not.toHaveProperty("code");
    expect(data.popularStores.map((s) => s.slug)).toEqual(["home-a"]);
    expect(data.popularStores[0]).toMatchObject({ activeCoupons: 1, verifiedCoupons: 1 });

    const kinds = data.activity.map((e) => `${e.store.slug}:${e.kind}`);
    expect(kinds).toContain("home-a:team_check_worked");
    expect(kinds).toContain("home-a:offer_added");
    expect(kinds).toContain("home-b:offer_added");
    expect(kinds.some((k) => k.startsWith("home-b:shopper_report"))).toBe(false); // pending evidence is not verification
    expect(kinds.some((k) => k.startsWith("home-draft"))).toBe(false);

    const stats = Object.fromEntries(data.stats.map((s) => [s.key, s.value]));
    expect(stats.activeCoupons).toBe(2);
    expect(stats.verifiedCoupons).toBe(1);
  });

  it("shows the same live counts for a store in Popular verified stores and Stores by category", async () => {
    const now = new Date();
    const cat = await createCategory(db, { name: "Test Category", slug: "test-category-consistency", status: "published", order: 0 }, now);
    for (const slug of ["home-a", "home-b"]) await col(db, "stores").updateOne({ slug }, { $set: { categoryIds: [cat._id] } });
    const extra = await createStore(db, { name: "Test Store home-c", slug: "home-c", websiteUrl: "https://home-c.example/", status: "published", categoryIds: [cat._id] }, now);
    const extra2 = await createStore(db, { name: "Test Store home-d", slug: "home-d", websiteUrl: "https://home-d.example/", status: "published", categoryIds: [cat._id] }, now);
    for (const st of [extra, extra2]) await createCoupon(db, coupon(st._id), now);
    // Stored counters drive candidate ORDER only; shown numbers are computed live.
    for (const st of await col(db, "stores").find({ categoryIds: cat._id }).toArray()) await recomputeStoreStats(db, st._id, now);
    const data = await loadHomeData(db, now);
    const tab = data.categories.find((c) => c.slug === "test-category-consistency");
    expect(tab).toBeDefined();
    for (const popular of data.popularStores) {
      const inTab = tab!.stores.find((s) => s.id === popular.id);
      if (inTab) expect(inTab).toEqual(popular);
    }
    expect(tab!.stores.find((s) => s.slug === "home-a")).toMatchObject({ activeCoupons: 1, verifiedCoupons: 1, bestOfferLabel: "20% off" });
  });

  it("counts every coupon of a store even when it has many (counting happens in the database)", async () => {
    const now = new Date();
    const big = await createStore(db, { name: "Test Store many", slug: "home-many", websiteUrl: "https://home-many.example/", status: "published", featuredOnHome: true, featuredOrder: 0 }, now);
    for (let i = 0; i < 40; i++) {
      const c = await createCoupon(db, coupon(big._id, { title: `TEST FIXTURE many ${i}`, discount: { unit: "percent", value: 5 + i } }), new Date(now.getTime() - 3 * HOUR));
      if (i < 30) await col(db, "coupons").updateOne({ _id: c._id }, { $set: { verification: { status: "verified", successCount: 1, failureCount: 0, lastVerifiedAt: new Date(now.getTime() - HOUR), lastSuccessAt: new Date(now.getTime() - HOUR) } } });
    }
    const data = await loadHomeData(db, now);
    const card = data.popularStores.find((s) => s.slug === "home-many");
    expect(card).toMatchObject({ activeCoupons: 40, verifiedCoupons: 30 });
    expect(card?.bestOfferLabel).toBeDefined();
    await col(db, "coupons").deleteMany({ storeId: big._id });
    await col(db, "stores").deleteOne({ _id: big._id });
  });

  it("recomputes stored store counters from records", async () => {
    const s = await col(db, "stores").findOne({ slug: "home-a" });
    expect(s?.stats).toMatchObject({ activeCoupons: 1, verifiedCoupons: 1 });
    const stats = await recomputeStoreStats(db, s!._id, new Date(Date.now() + 40 * DAY));
    expect(stats.verifiedCoupons).toBe(0); // stale after 30 days
    await recomputeStoreStats(db, s!._id);
  });

  it("lists published live deals with a computed discount; image-less deals stay out of Hottest Picks", async () => {
    const now = new Date();
    const a = await col(db, "stores").findOne({ slug: "home-a" });
    const base = { storeId: a!._id, categoryIds: [], productName: "Test product", destinationUrl: "https://home-a.example/p", images: [], labels: [] };
    await createDeal(db, { ...base, slug: "test-deal-live", title: "TEST FIXTURE deal", status: "published", featured: true, price: { originalMinor: 10000, saleMinor: 7499, currency: "USD" } }, now);
    await createDeal(db, { ...base, slug: "test-deal-draft", title: "TEST FIXTURE draft deal", status: "draft" }, now);
    await createDeal(db, { ...base, slug: "test-deal-expired", title: "TEST FIXTURE expired deal", status: "published", expiresAt: new Date(now.getTime() + 1000) }, now);
    const data = await loadHomeData(db, new Date(now.getTime() + 2000));
    expect(data.latestDeals.map((d) => d.slug)).toEqual(["test-deal-live"]);
    expect(data.latestDeals[0]).toMatchObject({ discountPercent: 25, saleMinor: 7499, originalMinor: 10000 });
    expect(data.hottestPicks).toEqual([]);
  });

  it("falls back to default settings when the stored settings are invalid", async () => {
    await col(db, "settings").updateOne({ _id: HOMEPAGE_SETTINGS_KEY }, { $set: { value: { thresholds: "broken" }, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
    expect(await getHomepageSettings(db)).toEqual(DEFAULT_HOMEPAGE_SETTINGS);
    await col(db, "settings").deleteOne({ _id: HOMEPAGE_SETTINGS_KEY });
  });
});

describe("import tool", () => {
  const FUTURE = new Date(Date.now() + 60 * DAY).toISOString();
  const bundle = () =>
    loadImportText(
      JSON.stringify({
        categories: [
          { name: "Test Fashion", slug: "test-fashion", status: "published" },
          { name: "Test Shoes", slug: "test-shoes", parent_slug: "test-fashion", status: "published", order: 2 },
        ],
        stores: [{ name: "Test Import Store", slug: "test-import-store", website_url: "https://import-store.example/", status: "published", category_slugs: ["test-fashion/test-shoes"], aliases: ["TIS"] }],
        coupons: [
          { store_slug: "test-import-store", title: "TEST FIXTURE 15% off", offer_type: "percent", discount_percent: 15, code: "IMPORTFIXTURE15", expires_at: FUTURE, status: "published" },
          { store_slug: "test-import-store", title: "TEST FIXTURE free shipping", offer_type: "free_shipping", status: "published" },
        ],
        deals: [{ store_slug: "test-import-store", title: "TEST FIXTURE deal", product_name: "Test product", destination_url: "https://import-store.example/p", price_original: "80", price_sale: "60", status: "published", category_slugs: "test-fashion" }],
      }),
      "json",
    );

  it("dry run validates the whole file and writes nothing", async () => {
    const loaded = bundle();
    if (!loaded.ok) throw new Error(loaded.error);
    const before = await Promise.all(["stores", "coupons", "deals", "categories", "audit_logs"].map((n) => db.collection(n).countDocuments()));
    const plan = await planImport(db, loaded.input);
    expect(plan.errors).toEqual([]);
    expect(plan.counts).toMatchObject({ categories: { create: 2 }, stores: { create: 1 }, coupons: { create: 2 }, deals: { create: 1 } });
    const after = await Promise.all(["stores", "coupons", "deals", "categories", "audit_logs"].map((n) => db.collection(n).countDocuments()));
    expect(after).toEqual(before);
  });

  it("applies in order, starts coupons unverified, audits without codes and recomputes stats", async () => {
    const loaded = bundle();
    if (!loaded.ok) throw new Error(loaded.error);
    const result = await applyImport(db, await planImport(db, loaded.input));
    expect(result).toMatchObject({ created: 6, updated: 0, skipped: 0, storesRecomputed: 1, auditEntries: 6 });

    const s = await col(db, "stores").findOne({ slug: "test-import-store" });
    const shoes = await col(db, "categories").findOne({ slug: "test-shoes" });
    expect(s?.categoryIds.map(String)).toEqual([String(shoes?._id)]);
    expect(s?.stats).toMatchObject({ activeCoupons: 2, verifiedCoupons: 0, activeDeals: 1 });
    const coupons = await col(db, "coupons").find({ storeId: s!._id }).toArray();
    expect(coupons.every((c) => c.source === "import" && c.verification.status === "unverified")).toBe(true);
    const deal = await col(db, "deals").findOne({ slug: { $regex: "^test-import-store" } });
    expect(deal?.discountPercent).toBe(25);
    const logs = await col(db, "audit_logs").find({ actorId: "import-cli" }).toArray();
    expect(logs).toHaveLength(6);
    expect(JSON.stringify(logs)).not.toContain("IMPORTFIXTURE15");
  });

  it("skips existing records on a second run, and updates only changed filled-in columns with --update", async () => {
    const loaded = bundle();
    if (!loaded.ok) throw new Error(loaded.error);
    const again = await planImport(db, loaded.input);
    expect(again.counts.stores.skip).toBe(1);
    expect(again.counts.categories.skip).toBe(2);
    expect(again.counts.deals.skip).toBe(1);
    expect(again.items.find((i) => i.entity === "coupons" && i.key.includes("15%"))?.reason).toMatch(/live coupon with this code exists/);

    const changed = loadImportText("name,slug,website_url,status,description\nTest Import Store,test-import-store,https://import-store.example/,published,New text\n", "csv", "stores");
    if (!changed.ok) throw new Error(changed.error);
    const plan = await planImport(db, changed.input, { update: true });
    expect(plan.items[0]).toMatchObject({ action: "update", changes: ["description"] });
    await applyImport(db, plan);
    const s = await col(db, "stores").findOne({ slug: "test-import-store" });
    expect(s).toMatchObject({ description: "New text", aliases: ["TIS"] }); // empty columns kept
    expect((await planImport(db, changed.input, { update: true })).items[0]?.action).toBe("unchanged");
  });

  it("updates a coupon by offer_id without logging its code", async () => {
    const c = await col(db, "coupons").findOne({ code: "IMPORTFIXTURE15" });
    const csv = `offer_id,store_slug,title,offer_type,discount_percent,code,status\n${c!.offerId},test-import-store,TEST FIXTURE 20% off,percent,20,IMPORTFIXTURE20,published\n`;
    const loaded = loadImportText(csv, "csv", "coupons");
    if (!loaded.ok) throw new Error(loaded.error);
    const plan = await planImport(db, loaded.input, { update: true });
    expect(plan.errors).toEqual([]);
    await applyImport(db, plan);
    const updated = await col(db, "coupons").findOne({ _id: c!._id });
    expect(updated).toMatchObject({ discount: { unit: "percent", value: 20 }, codeNormalized: "IMPORTFIXTURE20", verification: { status: "unverified" } });
    const log = await col(db, "audit_logs").find({ entityId: c!.offerId, action: "import.update" }).toArray();
    expect(log).toHaveLength(1);
    expect(JSON.stringify(log)).not.toMatch(/IMPORTFIXTURE/);
  });

  it("reports errors (in-file duplicates, missing stores, domain conflicts, offer_id without --update) and refuses to apply", async () => {
    const input: ImportInput = {
      stores: [
        { line: 2, values: { name: "Dup", slug: "test-dup", website_url: "https://dup.example/", status: "draft" } },
        { line: 3, values: { name: "Dup", slug: "test-dup", website_url: "https://dup2.example/", status: "draft" } },
        { line: 4, values: { name: "Clash", slug: "test-clash", website_url: "https://www.import-store.example/", status: "draft" } },
      ],
      coupons: [
        { line: 2, values: { store_slug: "no-such-store", title: "T", offer_type: "sale", status: "draft" } },
        { line: 3, values: { offer_id: "AAAAAAAAAAAA", store_slug: "test-import-store", title: "T", offer_type: "sale", status: "draft" } },
      ],
    };
    const plan = await planImport(db, input);
    expect(plan.ok).toBe(false);
    const msgs = plan.errors.map((e) => `${e.entity}:${e.line}:${e.field}`);
    expect(msgs).toEqual(expect.arrayContaining(["stores:3:slug", "stores:4:website_url", "coupons:2:store_slug", "coupons:3:offer_id"]));
    const before = await col(db, "stores").countDocuments();
    await expect(applyImport(db, plan)).rejects.toThrow(/Nothing was written/);
    expect(await col(db, "stores").countDocuments()).toBe(before);
  });

  it("rejects unknown columns before reading rows", async () => {
    const plan = await planImport(db, { stores: [{ line: 2, values: { name: "X", expiry_date: "x" } }] });
    expect(plan.errors[0]?.message).toMatch(/unknown column\(s\): expiry_date/);
  });
});
