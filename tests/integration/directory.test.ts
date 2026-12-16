/**
 * Directory, category and search queries (Phase 5) against the isolated
 * *_test database. Every record is a clearly fake TEST FIXTURE (example
 * domains) and is dropped afterwards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db, ObjectId } from "mongodb";
import { createStore, searchPublishedStores } from "@/features/stores/repository";
import { createCategory } from "@/features/categories/repository";
import { createCoupon } from "@/features/coupons/repository";
import { createDeal } from "@/features/deals/repository";
import { addVerificationRecord } from "@/features/verification/repository";
import { loadCategoryDirectory, loadCategoryPage, loadStoresDirectory, searchSite } from "@/features/directory/queries";
import { DIRECTORY_PAGE_SIZE } from "@/features/directory/constants";
import { freshTestDb, teardown } from "./helpers";

let db: Db;
const now = new Date("2026-12-15T12:00:00Z");
const HOUR = 3_600_000;
let fashion: ObjectId, shoes: ObjectId, jackets: ObjectId, tech: ObjectId, hidden: ObjectId;

async function store(name: string, slug: string, extra: Partial<Parameters<typeof createStore>[1]> = {}) {
  return createStore(db, { name, slug, websiteUrl: `https://www.${slug}.example/`, status: "published", ...extra }, now);
}

beforeAll(async () => {
  db = await freshTestDb();
  fashion = (await createCategory(db, { name: "Test Fashion", slug: "test-fashion", status: "published", order: 1, description: "Fixture category." }, now))._id;
  tech = (await createCategory(db, { name: "Test Tech", slug: "test-tech", status: "published", order: 2 }, now))._id;
  hidden = (await createCategory(db, { name: "Test Hidden", slug: "test-hidden", status: "draft", order: 3 }, now))._id;
  shoes = (await createCategory(db, { name: "Test Shoes", slug: "shoes", parentId: fashion, status: "published", order: 1 }, now))._id;
  jackets = (await createCategory(db, { name: "Test Jackets", slug: "jackets", parentId: fashion, status: "published", order: 2 }, now))._id;
  // Same subcategory slug under another parent: slugs are unique within a parent only.
  await createCategory(db, { name: "Test Tech Shoes", slug: "shoes", parentId: tech, status: "published", order: 1 }, now);

  await store("Adidas Test", "adidas-test", { categoryIds: [fashion, shoes], aliases: ["Three Stripes Test"] });
  await store("Bravo Jackets Test", "bravo-test", { categoryIds: [jackets] });
  await store("Gadget Hub Test", "gadget-test", { categoryIds: [tech] });
  await store("7 Days Test", "seven-test", { categoryIds: [hidden] });
  await store("Draft Store Test", "draft-test", { status: "draft", categoryIds: [fashion] });
  // Enough "Z" stores for two directory pages.
  for (let i = 0; i < DIRECTORY_PAGE_SIZE + 2; i++) await store(`Zeta Test ${String(i).padStart(2, "0")}`, `zeta-test-${i}`);

  // One currently verified coupon and one unverified coupon at Adidas, one deal in Fashion.
  const adidas = (await db.collection("stores").findOne({ slug: "adidas-test" }))!;
  const verified = await createCoupon(
    db,
    { storeId: adidas._id, offerType: "percent", title: "TEST FIXTURE 20% off", discount: { unit: "percent", value: 20 }, code: "FIXTURE20", appliesTo: "storewide", stacking: "unknown", status: "published", source: "admin" },
    now,
  );
  await addVerificationRecord(db, { couponId: verified._id, storeId: adidas._id, source: "admin", result: "success", evidenceStatus: "none", verifiedAt: new Date(now.getTime() - HOUR) }, now);
  await createCoupon(
    db,
    { storeId: adidas._id, offerType: "percent", title: "TEST FIXTURE 10% off", discount: { unit: "percent", value: 10 }, code: "FIXTURE10", appliesTo: "storewide", stacking: "unknown", status: "published", source: "admin" },
    now,
  );
  await createDeal(
    db,
    {
      storeId: adidas._id,
      categoryIds: [fashion],
      slug: "test-fixture-deal",
      title: "TEST FIXTURE deal",
      productName: "Fixture product",
      destinationUrl: "https://adidas-test.example/p",
      images: [],
      labels: [],
      status: "published",
      price: { currency: "USD", saleMinor: 5000, originalMinor: 10000 },
    },
    now,
  );
});
afterAll(() => teardown(db));

describe("All Stores directory", () => {
  it("lists published stores A–Z with # first, paginates, and counts letters", async () => {
    const p1 = (await loadStoresDirectory(db, { letter: null, categorySlug: null, page: 1 }, now))!;
    expect(p1.total).toBe(4 + DIRECTORY_PAGE_SIZE + 2);
    expect(p1.pageCount).toBe(2);
    expect(p1.stores).toHaveLength(DIRECTORY_PAGE_SIZE);
    expect(p1.stores.map((s) => s.name).slice(0, 4)).toEqual(["7 Days Test", "Adidas Test", "Bravo Jackets Test", "Gadget Hub Test"]);
    expect(p1.stores.some((s) => s.slug === "draft-test")).toBe(false);
    expect(p1.letters.find((l) => l.bucket === "z")!.count).toBe(DIRECTORY_PAGE_SIZE + 2);
    expect(p1.letters.find((l) => l.bucket === "0-9")!.count).toBe(1);
    expect(p1.letters.find((l) => l.bucket === "q")!.count).toBe(0);
    const p2 = (await loadStoresDirectory(db, { letter: null, categorySlug: null, page: 2 }, now))!;
    expect(p2.stores).toHaveLength(6);
    expect(await loadStoresDirectory(db, { letter: null, categorySlug: null, page: 3 }, now)).toBeNull();
  });

  it("shows live counts only from real coupons (verified needs a fresh success)", async () => {
    const a = (await loadStoresDirectory(db, { letter: "a", categorySlug: null, page: 1 }, now))!;
    expect(a.stores.map((s) => s.slug)).toEqual(["adidas-test"]);
    expect(a.stores[0]).toMatchObject({ activeCoupons: 2, verifiedCoupons: 1, bestOfferLabel: "20% off" });
    const g = (await loadStoresDirectory(db, { letter: "g", categorySlug: null, page: 1 }, now))!;
    expect(g.stores[0]).toMatchObject({ activeCoupons: 0, verifiedCoupons: 0 });
    expect(g.stores[0].bestOfferLabel).toBeUndefined();
  });

  it("filters by a top-level category including its subcategories, and rejects unknown input", async () => {
    const f = (await loadStoresDirectory(db, { letter: null, categorySlug: "test-fashion", page: 1 }, now))!;
    expect(f.category).toEqual({ name: "Test Fashion", slug: "test-fashion" });
    expect(f.stores.map((s) => s.slug)).toEqual(["adidas-test", "bravo-test"]);
    expect(f.categories.map((c) => [c.slug, c.storeCount])).toEqual([
      ["test-fashion", 2],
      ["test-tech", 1],
    ]);
    expect(await loadStoresDirectory(db, { letter: null, categorySlug: "test-hidden", page: 1 }, now)).toBeNull();
    expect(await loadStoresDirectory(db, { letter: null, categorySlug: "shoes", page: 1 }, now)).toBeNull();
    expect(await loadStoresDirectory(db, { letter: "aa", categorySlug: null, page: 1 }, now)).toBeNull();
    expect(await loadStoresDirectory(db, { letter: null, categorySlug: "Bad Slug", page: 1 }, now)).toBeNull();
  });

  it("an empty letter is a valid, honest empty page", async () => {
    const q = (await loadStoresDirectory(db, { letter: "q", categorySlug: null, page: 1 }, now))!;
    expect(q).toMatchObject({ total: 0, page: 1, pageCount: 1, stores: [] });
  });
});

describe("categories", () => {
  it("lists published categories in admin order with de-duplicated store counts", async () => {
    const d = await loadCategoryDirectory(db);
    expect(d.categories.map((c) => c.slug)).toEqual(["test-fashion", "test-tech"]);
    const f = d.categories[0];
    // Adidas is linked to Fashion AND Shoes: counted once for Fashion.
    expect(f.storeCount).toBe(2);
    expect(f.children.map((c) => [c.slug, c.storeCount])).toEqual([
      ["shoes", 1],
      ["jackets", 1],
    ]);
    expect(f.description).toBe("Fixture category.");
    expect(d.totalStores).toBe(4 + DIRECTORY_PAGE_SIZE + 2);
  });

  it("a top-level page lists its subcategories' stores, verified coupons and deals", async () => {
    const p = (await loadCategoryPage(db, { slug: "test-fashion", subSlug: null, page: 1 }, now))!;
    expect(p.parent).toBeNull();
    expect(p.stores.map((s) => s.slug)).toEqual(["adidas-test", "bravo-test"]);
    expect(p.subcategories.map((s) => s.slug)).toEqual(["shoes", "jackets"]);
    expect(p.coupons.map((c) => c.title)).toEqual(["TEST FIXTURE 20% off"]);
    expect(JSON.stringify(p)).not.toMatch(/FIXTURE20|FIXTURE10/);
    expect(p.deals.map((d) => d.title)).toEqual(["TEST FIXTURE deal"]);
  });

  it("resolves a subcategory within its own parent only", async () => {
    const s = (await loadCategoryPage(db, { slug: "test-fashion", subSlug: "jackets", page: 1 }, now))!;
    expect(s.category.name).toBe("Test Jackets");
    expect(s.parent).toEqual({ name: "Test Fashion", slug: "test-fashion" });
    expect(s.stores.map((x) => x.slug)).toEqual(["bravo-test"]);
    const techShoes = (await loadCategoryPage(db, { slug: "test-tech", subSlug: "shoes", page: 1 }, now))!;
    expect(techShoes.category.name).toBe("Test Tech Shoes");
    expect(techShoes.total).toBe(0);
    expect(await loadCategoryPage(db, { slug: "test-tech", subSlug: "jackets", page: 1 }, now)).toBeNull();
    expect(await loadCategoryPage(db, { slug: "shoes", subSlug: null, page: 1 }, now)).toBeNull();
    expect(await loadCategoryPage(db, { slug: "test-hidden", subSlug: null, page: 1 }, now)).toBeNull();
    expect(await loadCategoryPage(db, { slug: "test-fashion", subSlug: null, page: 2 }, now)).toBeNull();
  });
});

describe("search (D-065)", () => {
  const slugs = async (q: string) => (await searchSite(db, q, 1, now))!.stores.map((s) => s.slug);

  it("matches names, aliases and domains, including mid-word, best match first", async () => {
    expect(await slugs("adidas test")).toEqual(["adidas-test"]);
    expect(await slugs("dida")).toEqual(["adidas-test"]);
    expect(await slugs("stripes")).toEqual(["adidas-test"]);
    expect(await slugs("gadget-test.example")).toEqual(["gadget-test"]);
    expect(await slugs("jackets")).toEqual(["bravo-test"]);
    const ranked = (await searchSite(db, "test", 1, now))!;
    // Every published fixture contains "test"; drafts never appear.
    expect(ranked.total).toBe(4 + DIRECTORY_PAGE_SIZE + 2);
    expect(ranked.stores.some((s) => s.slug === "draft-test")).toBe(false);
  });

  it("ranks exact and prefix matches before mid-word matches", async () => {
    await store("Ring Test", "ring-test");
    await store("Spring Test", "spring-test");
    expect((await slugs("ring")).slice(0, 2)).toEqual(["ring-test", "spring-test"]);
  });

  it("does not match the top-level domain, and treats regex characters literally", async () => {
    expect(await slugs("example")).toEqual([]);
    expect(await slugs(".*")).toEqual([]);
    expect(await slugs("(")).toEqual([]);
    expect(await slugs("a")).toEqual(["adidas-test"]);
  });

  it("finds published categories and verified coupons, never codes", async () => {
    const r = (await searchSite(db, "adidas", 1, now))!;
    expect(r.coupons.map((c) => c.title)).toEqual(["TEST FIXTURE 20% off"]);
    expect(JSON.stringify(r)).not.toMatch(/FIXTURE20|FIXTURE10/);
    const c = (await searchSite(db, "shoes", 1, now))!;
    expect(c.categories).toEqual([
      { name: "Test Shoes", slug: "shoes", parent: { name: "Test Fashion", slug: "test-fashion" } },
      { name: "Test Tech Shoes", slug: "shoes", parent: { name: "Test Tech", slug: "test-tech" } },
    ]);
    expect((await searchSite(db, "hidden", 1, now))!.categories).toEqual([]);
  });

  it("returns an honest empty result and rejects pages past the end", async () => {
    expect(await searchSite(db, "no such store zz", 1, now)).toMatchObject({ total: 0, stores: [], categories: [], coupons: [] });
    expect(await searchSite(db, "   ", 1, now)).toMatchObject({ query: "", total: 0 });
    expect(await searchSite(db, "adidas", 2, now)).toBeNull();
  });

  it("autocomplete uses the same matching, capped at the limit", async () => {
    expect((await searchPublishedStores(db, "dida")).map((s) => s.slug)).toEqual(["adidas-test"]);
    expect(await searchPublishedStores(db, "zeta", 8)).toHaveLength(8);
    const [first] = await searchPublishedStores(db, "adidas");
    expect(Object.keys(first)).not.toContain("searchKeys");
    expect(Object.keys(first)).not.toContain("match");
  });
});
