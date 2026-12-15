/**
 * The owner's researched merchant and category file (data/research/), imported
 * and then published with the import tool, in the isolated *_test database only
 * (D-058). It checks what production would show once the owner applies the same
 * two steps to the real database: real names, websites and descriptions, and
 * never a coupon count, verification figure or other invented number.
 * No coupon, deal, review or verification record is created here.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { loadImportText } from "@/features/import/load";
import { applyImport, planImport } from "@/features/import/service";
import { loadHomeData } from "@/features/home/queries";
import { selectHomeView } from "@/features/home/view";
import { listPublishedCategoryTree } from "@/features/categories/repository";
import { listFeaturedPublishedStores } from "@/features/stores/repository";
import { handleCategoryMenu, handleStoreSearch, handleStoresByLetter } from "@/features/navigation/public-api";
import { freshTestDb, teardown } from "./helpers";

const RESEARCH = path.resolve(__dirname, "../../data/research");
const read = (file: string) => {
  const loaded = loadImportText(readFileSync(path.join(RESEARCH, file), "utf8"), "json");
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.input;
};
type Row = Record<string, string>;
const source = JSON.parse(readFileSync(path.join(RESEARCH, "merchant-candidates-import.json"), "utf8")) as { categories: Row[]; stores: Row[] };
const req = (p: string) => new Request(`http://localhost${p}`);
/** Applying 52 records writes each with its audit entry, one round trip at a time: slow against a remote test cluster. */
const BULK_WRITE_TIMEOUT = 180_000;

let db: Db;
beforeAll(async () => {
  db = await freshTestDb();
});
afterAll(() => teardown(db));

describe("researched merchant file", () => {
  it("contains 19 merchants (Etsy excluded), 9 main categories and 24 subcategories, all drafts with descriptions", () => {
    expect(source.stores).toHaveLength(19);
    expect(source.stores.some((s) => /etsy/i.test(`${s.name} ${s.slug} ${s.website_url}`))).toBe(false);
    expect(source.categories.filter((c) => !c.parent_slug)).toHaveLength(9);
    expect(source.categories.filter((c) => c.parent_slug)).toHaveLength(24);
    for (const s of source.stores) {
      expect(s.status).toBe("draft");
      expect(s.website_url).toMatch(/^https:\/\//);
      expect(s.description.trim().length).toBeGreaterThan(40);
      expect(s.logo_url).toBe(""); // no merchant logo URL until permission is recorded
    }
    // No offer data of any kind in the merchant file.
    expect(Object.keys(source)).toEqual(["categories", "stores"]);
  });

  it("the publish file changes only the status of the same records", () => {
    const publish = JSON.parse(readFileSync(path.join(RESEARCH, "merchant-candidates-publish.json"), "utf8")) as typeof source;
    expect(publish.stores.map((s) => s.slug)).toEqual(source.stores.map((s) => s.slug));
    expect(publish.categories.map((c) => `${c.parent_slug}/${c.slug}`)).toEqual(source.categories.map((c) => `${c.parent_slug}/${c.slug}`));
    expect([...publish.stores, ...publish.categories].every((r) => r.status === "published")).toBe(true);
    for (const s of publish.stores) expect(Object.keys(s).sort()).toEqual(["name", "slug", "status", "website_url"]);
  });
});

describe("import, then publish (test database)", () => {
  it("dry run plans 33 categories and 19 stores and writes nothing", async () => {
    const plan = await planImport(db, read("merchant-candidates-import.json"));
    expect(plan.errors).toEqual([]);
    expect(plan.counts).toMatchObject({ categories: { create: 33 }, stores: { create: 19 }, coupons: { create: 0 }, deals: { create: 0 } });
    expect(await col(db, "stores").countDocuments()).toBe(0);
  });

  it("drafts stay invisible: homepage, menus and search show nothing", async () => {
    const result = await applyImport(db, await planImport(db, read("merchant-candidates-import.json")));
    // Exactly what step 1 writes (reported to the owner): 33 categories and 19 stores created,
    // one audit entry each, and the (zero) statistics of the 19 new stores computed.
    expect(result).toEqual({ created: 52, updated: 0, skipped: 0, storesRecomputed: 19, auditEntries: 52 });
    expect(await col(db, "stores").countDocuments({ status: "draft" })).toBe(19);
    expect(await col(db, "categories").countDocuments({ status: "draft" })).toBe(33);
    expect(await col(db, "audit_logs").countDocuments({ actorId: "import-cli", action: "import.create" })).toBe(52);
    const data = await loadHomeData(db, new Date());
    expect(data.categories).toEqual([]);
    expect(await listPublishedCategoryTree(db)).toEqual([]);
    const search = (await (await handleStoreSearch(db, req("/api/search/stores/?q=ni"))).json()) as { results: unknown[] };
    expect(search.results).toEqual([]);
    // Run too early, the featured-candidates file would also publish its 8 stores: its dry run shows "status".
    const early = await planImport(db, read("merchant-candidates-featured.json"), { update: true });
    expect(early.items.every((i) => i.changes?.includes("status"))).toBe(true);
  }, BULK_WRITE_TIMEOUT);

  it("publishing with --update changes only the status", async () => {
    const plan = await planImport(db, read("merchant-candidates-publish.json"), { update: true });
    expect(plan.errors).toEqual([]);
    expect(plan.counts).toMatchObject({ categories: { update: 33 }, stores: { update: 19 } });
    for (const item of plan.items) expect(item.changes).toEqual(["status"]);
    // Exactly what step 2 writes: 52 status changes, 52 audit entries (before and after), stats recomputed.
    expect(await applyImport(db, plan)).toEqual({ created: 0, updated: 52, skipped: 0, storesRecomputed: 19, auditEntries: 52 });
    expect(await col(db, "audit_logs").countDocuments({ actorId: "import-cli", action: "import.update" })).toBe(52);
    // Running the publish file again changes nothing.
    const again = await planImport(db, read("merchant-candidates-publish.json"), { update: true });
    expect(again.counts).toMatchObject({ categories: { unchanged: 33 }, stores: { unchanged: 19 } });
    expect(await col(db, "stores").countDocuments({ status: "published" })).toBe(19);
    const nike = await col(db, "stores").findOne({ slug: "nike" });
    expect(nike?.description).toBe(source.stores.find((s) => s.slug === "nike")?.description);
    expect(nike?.categoryIds).toHaveLength(5); // associations kept from the first import
    expect(nike?.stats).toMatchObject({ activeCoupons: 0, verifiedCoupons: 0 });
    expect(await col(db, "coupons").countDocuments()).toBe(0);
    expect(await col(db, "coupon_verifications").countDocuments()).toBe(0);
  }, BULK_WRITE_TIMEOUT);

  it("homepage category tabs show factual profile cards, with the default minimum of 2 stores (D-059)", async () => {
    const now = new Date();
    const data = await loadHomeData(db, now);
    // Default settings (D-059): a tab needs at least 2 stores and shows up to 8, in admin category order.
    // Marketplaces (eBay only) and Office Supplies (Staples only) have one store each, so they stay hidden.
    expect(data.categories.map((c) => c.name)).toEqual([
      "Sportswear & Shoes",
      "Electronics",
      "Beauty",
      "Home & Furniture",
      "Home Improvement",
      "Department Stores",
      "Pet Supplies",
    ]);
    for (const tab of data.categories) {
      for (const card of tab.stores) {
        const row = source.stores.find((s) => s.slug === card.slug)!;
        expect(card.profile?.description).toBe(row.description);
        expect(card).toMatchObject({ activeCoupons: 0, verifiedCoupons: 0 });
        expect(card.logoUrl ?? null).toBeNull();
      }
    }
    expect(data.categories.map((c) => c.stores.length)).toEqual([5, 8, 3, 3, 2, 2, 2]);
    expect(data.categories[6].stores.map((s) => s.name)).toEqual(["Chewy", "Walmart"]);
    expect(data.categories[0].stores.map((s) => s.name)).toEqual(["adidas", "New Balance", "Nike", "PUMA", "Under Armour"]);
    // No section that needs offers or verification appears.
    const v = selectHomeView(data, { now, howWeVerifyApproved: false, azDirectoryAvailable: false });
    expect([v.bestCoupons, v.popularStores, v.activity, v.stats, v.hottestPicks, v.latestDeals, v.reviews]).toEqual(Array(7).fill(null));
    expect(v.categories?.map((c) => c.slug)).toEqual(["sportswear-shoes", "electronics", "beauty", "home-furniture", "home-improvement", "department-stores", "pet-supplies"]);
    expect(JSON.stringify(v.categories)).not.toMatch(/"(activeCoupons|verifiedCoupons|activeDeals)":[1-9]/);
  });

  it("the Categories menu lists published categories with their subcategories", async () => {
    const res = await handleCategoryMenu(db, req("/api/nav/categories/"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { results: { name: string; slug: string; children: { slug: string }[] }[] };
    expect(body.results).toHaveLength(9);
    expect(body.results[0]).toMatchObject({ name: "Sportswear & Shoes", slug: "sportswear-shoes" });
    expect(body.results[0].children.map((c) => c.slug)).toEqual(["sneakers", "running", "activewear", "sports-equipment"]);
    expect(body.results.find((c) => c.slug === "department-stores")?.children).toEqual([]);
  });

  it("hides a subcategory or category again when it is unpublished", async () => {
    await col(db, "categories").updateOne({ slug: "running" }, { $set: { status: "draft" } });
    let tree = await listPublishedCategoryTree(db);
    expect(tree[0].children.map((c) => c.slug)).not.toContain("running");
    await col(db, "categories").updateOne({ slug: "running" }, { $set: { status: "published" } });
    await col(db, "categories").updateOne({ slug: "pet-supplies", parentId: { $exists: false } }, { $set: { status: "draft" } });
    tree = await listPublishedCategoryTree(db);
    expect(tree.map((c) => c.slug)).not.toContain("pet-supplies");
    await col(db, "categories").updateOne({ slug: "pet-supplies", parentId: { $exists: false } }, { $set: { status: "published" } });
  });

  it("the Stores menu and search return the real published merchants", async () => {
    const letter = (await (await handleStoresByLetter(db, req("/api/nav/stores/?letter=n"))).json()) as { results: { name: string; domain: string }[] };
    expect(letter.results.map((r) => r.name).sort()).toEqual(["New Balance", "Newegg", "Nike"]);
    const search = (await (await handleStoreSearch(db, req("/api/search/stores/?q=seph"))).json()) as { results: { name: string; slug: string; domain: string }[] };
    expect(search.results).toEqual([{ name: "Sephora", slug: "sephora", domain: "sephora.com" }]);
  });

  it("the footer lists featured stores only once the owner marks them featured", async () => {
    expect(await listFeaturedPublishedStores(db)).toEqual([]);
    const tree = await listPublishedCategoryTree(db, { limit: 5, childLimit: 0 });
    expect(tree.map((c) => c.slug)).toHaveLength(5);
    expect(tree.every((c) => c.children.length === 0)).toBe(true);
  });

  it("featured candidates (D-060): after publishing, only the featured fields change, and no eligibility rule is bypassed", async () => {
    const plan = await planImport(db, read("merchant-candidates-featured.json"), { update: true });
    expect(plan.errors).toEqual([]);
    expect(plan.counts).toMatchObject({ stores: { update: 8 } });
    for (const item of plan.items) expect(item.changes?.sort()).toEqual(["featuredOnHome", "featuredOrder"]);
    expect(await applyImport(db, plan)).toMatchObject({ updated: 8, auditEntries: 8 });

    // Footer "Popular stores": the first 5 candidates in featured order (shown only once store pages exist).
    expect((await listFeaturedPublishedStores(db)).map((s) => s.name)).toEqual(["Nike", "adidas", "Best Buy", "Newegg", "Walmart"]);
    // Featured status alone shows nothing that needs offers or verification.
    const now = new Date();
    const data = await loadHomeData(db, now);
    expect([data.chips, data.popularStores, data.featuredMerchants]).toEqual([[], [], []]);
    const v = selectHomeView(data, { now, howWeVerifyApproved: false, azDirectoryAvailable: false });
    expect([v.chips, v.popularStores, v.bestCoupons, v.stats, v.activity]).toEqual([null, null, null, null, null]);
    expect(JSON.stringify(v.categories)).not.toMatch(/"(activeCoupons|verifiedCoupons)":[1-9]/);
    expect(await col(db, "coupons").countDocuments()).toBe(0);
    expect(await col(db, "coupon_verifications").countDocuments()).toBe(0);
  });
});
