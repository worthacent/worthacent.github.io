/**
 * Deal, holiday and special discount queries (Phase 6) against the isolated
 * *_test database. Every record is a clearly fake TEST FIXTURE (example
 * domains, "TEST FIXTURE" titles) and is dropped afterwards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db, ObjectId } from "mongodb";
import { createStore } from "@/features/stores/repository";
import { createCategory } from "@/features/categories/repository";
import { createCoupon } from "@/features/coupons/repository";
import { createDeal, type NewDeal } from "@/features/deals/repository";
import { loadAudiencePage, loadDealPage, loadDealsDirectory, loadHolidayDirectory, loadHolidayPage } from "@/features/deal-pages/queries";
import { DEALS_PAGE_SIZE, DEFAULT_DEAL_FILTERS, type DealFilters } from "@/features/deal-pages/filters";
import { searchSite } from "@/features/directory/queries";
import { freshTestDb, isValidationError, teardown } from "./helpers";

let db: Db;
const now = new Date("2026-11-20T15:00:00Z");
const DAY = 86_400_000;
let gear: ObjectId, tents: ObjectId, books: ObjectId;
let alpha: ObjectId, beta: ObjectId, draftStore: ObjectId;

const f = (change: Partial<DealFilters> = {}): DealFilters => ({ ...DEFAULT_DEAL_FILTERS, ...change });

async function deal(storeId: ObjectId, slug: string, extra: Partial<NewDeal> = {}, createdAt = now) {
  return createDeal(
    db,
    {
      storeId,
      categoryIds: [],
      slug,
      title: `TEST FIXTURE ${slug}`,
      productName: `Fixture product ${slug}`,
      destinationUrl: `https://shop.example/${slug}`,
      images: [],
      labels: [],
      status: "published",
      ...extra,
    },
    createdAt,
  );
}

beforeAll(async () => {
  db = await freshTestDb();
  gear = (await createCategory(db, { name: "Test Gear", slug: "test-gear", status: "published", order: 1 }, now))._id;
  tents = (await createCategory(db, { name: "Test Tents", slug: "tents", parentId: gear, status: "published", order: 1 }, now))._id;
  books = (await createCategory(db, { name: "Test Books", slug: "test-books", status: "published", order: 2 }, now))._id;
  const mk = (name: string, slug: string, status: "published" | "draft" = "published", categoryIds: ObjectId[] = []) =>
    createStore(db, { name, slug, websiteUrl: `https://www.${slug}.example/`, status, categoryIds }, now);
  alpha = (await mk("Alpha Outdoors Test", "alpha-test", "published", [gear]))._id;
  beta = (await mk("Beta Books Test", "beta-test", "published", [books]))._id;
  draftStore = (await mk("Draft Store Test", "draft-store-test", "draft", [gear]))._id;

  const coupon = await createCoupon(
    db,
    {
      storeId: alpha,
      offerType: "percent",
      title: "TEST FIXTURE 10% off tents",
      discount: { unit: "percent", value: 10 },
      code: "FIXTURETENT",
      appliesTo: "storewide",
      stacking: "unknown",
      status: "published",
      source: "admin",
      occasions: ["black-friday"],
      audiences: ["student"],
    },
    now,
  );

  // Alpha: a tent with a computed 50% discount, attached coupon and occasions.
  await deal(alpha, "tent-deal", { categoryIds: [tents], price: { currency: "USD", originalMinor: 20_000, saleMinor: 10_000 }, couponId: coupon._id, occasions: ["black-friday", "cyber-monday"], description: "Fixture description." }, new Date(now.getTime() - 3 * DAY));
  // Alpha: cheap item without an original price (no discount), ends soon.
  await deal(alpha, "cheap-deal", { categoryIds: [gear], price: { currency: "USD", saleMinor: 1_500 }, expiresAt: new Date(now.getTime() + DAY), audiences: ["military"] }, new Date(now.getTime() - 2 * DAY));
  // Beta: no price at all.
  await deal(beta, "book-deal", { categoryIds: [books], featured: true }, new Date(now.getTime() - DAY));
  // Not shown: ended, not started, draft, unpublished store.
  await deal(alpha, "ended-deal", { categoryIds: [tents], price: { currency: "USD", originalMinor: 9_000, saleMinor: 6_000 }, expiresAt: new Date(now.getTime() - DAY), occasions: ["black-friday"] }, new Date(now.getTime() - 10 * DAY));
  await deal(alpha, "future-deal", { startsAt: new Date(now.getTime() + DAY) });
  await deal(alpha, "draft-deal", { status: "draft" });
  await deal(draftStore, "hidden-store-deal", { occasions: ["black-friday"] });
});
afterAll(() => teardown(db));

describe("deals directory", () => {
  it("lists live deals of published stores only, newest first, with facets", async () => {
    const d = (await loadDealsDirectory(db, f(), now))!;
    expect(d.deals.map((x) => x.slug)).toEqual(["book-deal", "cheap-deal", "tent-deal"]);
    expect(d.total).toBe(3);
    expect(d.storeOptions).toEqual([
      { name: "Alpha Outdoors Test", slug: "alpha-test", count: 2 },
      { name: "Beta Books Test", slug: "beta-test", count: 1 },
    ]);
    // A deal in a subcategory counts once for its top-level category.
    expect(d.categoryOptions).toEqual([
      { name: "Test Gear", slug: "test-gear", count: 2 },
      { name: "Test Books", slug: "test-books", count: 1 },
    ]);
  });

  it("filters by store, category family, price bucket and computed discount", async () => {
    expect((await loadDealsDirectory(db, f({ store: "alpha-test" }), now))!.deals.map((x) => x.slug)).toEqual(["cheap-deal", "tent-deal"]);
    expect((await loadDealsDirectory(db, f({ category: "test-gear" }), now))!.deals.map((x) => x.slug)).toEqual(["cheap-deal", "tent-deal"]);
    expect((await loadDealsDirectory(db, f({ price: "under-25" }), now))!.deals.map((x) => x.slug)).toEqual(["cheap-deal"]);
    expect((await loadDealsDirectory(db, f({ price: "100-200" }), now))!.deals.map((x) => x.slug)).toEqual(["tent-deal"]);
    expect((await loadDealsDirectory(db, f({ discount: 50 }), now))!.deals.map((x) => x.slug)).toEqual(["tent-deal"]);
    expect((await loadDealsDirectory(db, f({ discount: 75 }), now))!.total).toBe(0);
  });

  it("sorts with missing values last", async () => {
    const slugs = async (sort: DealFilters["sort"]) => (await loadDealsDirectory(db, f({ sort }), now))!.deals.map((x) => x.slug);
    expect(await slugs("price-low")).toEqual(["cheap-deal", "tent-deal", "book-deal"]);
    expect(await slugs("price-high")).toEqual(["tent-deal", "cheap-deal", "book-deal"]);
    expect((await slugs("discount"))[0]).toBe("tent-deal");
    expect((await slugs("ending"))[0]).toBe("cheap-deal");
  });

  it("returns not found for an unknown or unpublished store, an unknown category and a page past the end", async () => {
    expect(await loadDealsDirectory(db, f({ store: "no-such-store" }), now)).toBeNull();
    expect(await loadDealsDirectory(db, f({ store: "draft-store-test" }), now)).toBeNull();
    expect(await loadDealsDirectory(db, f({ category: "tents" }), now)).toBeNull();
    expect(await loadDealsDirectory(db, f({ page: 2 }), now)).toBeNull();
    expect(DEALS_PAGE_SIZE).toBe(24);
  });
});

describe("deal page", () => {
  it("shows a live deal with its attached live coupon (no code), categories, occasions and the amount off", async () => {
    const p = (await loadDealPage(db, "tent-deal", now))!;
    expect(p.deal).toMatchObject({ state: "active", saleMinor: 10_000, originalMinor: 20_000, discountPercent: 50, amountOffMinor: 10_000, description: "Fixture description." });
    expect(p.store).toMatchObject({ name: "Alpha Outdoors Test", slug: "alpha-test" });
    expect(p.coupon).toMatchObject({ title: "TEST FIXTURE 10% off tents", hasCode: true, verification: "unverified" });
    expect(JSON.stringify(p)).not.toContain("FIXTURETENT");
    expect(p.categories.map((c) => c.slug)).toEqual(["tents"]);
    expect(p.occasions).toEqual([
      { slug: "black-friday", name: "Black Friday" },
      { slug: "cyber-monday", name: "Cyber Monday" },
    ]);
    expect(p.relatedDeals.map((d) => d.slug)).toEqual(["cheap-deal"]);
  });

  it("keeps an ended deal reachable as expired, without its coupon", async () => {
    const p = (await loadDealPage(db, "ended-deal", now))!;
    expect(p.deal.state).toBe("expired");
    expect(p.coupon).toBeNull();
  });

  it("does not show deals that have not started, drafts, deals of unpublished stores or unknown slugs", async () => {
    for (const slug of ["future-deal", "draft-deal", "hidden-store-deal", "no-such-deal", "Bad Slug"]) expect(await loadDealPage(db, slug, now)).toBeNull();
  });

  it("a deal without an original price has no discount or amount off", async () => {
    const p = (await loadDealPage(db, "cheap-deal", now))!;
    expect(p.deal.discountPercent).toBeUndefined();
    expect(p.deal.amountOffMinor).toBeUndefined();
  });
});

describe("holidays and special discounts", () => {
  it("counts only live offers of published stores per occasion", async () => {
    const dir = await loadHolidayDirectory(db, now);
    const all = [...dir.dated, ...dir.seasons];
    expect(all.find((h) => h.slug === "black-friday")!.offerCount).toBe(2); // coupon + tent-deal (not the ended deal or the hidden store)
    expect(all.find((h) => h.slug === "cyber-monday")!.offerCount).toBe(1);
    expect(all.find((h) => h.slug === "christmas")!.offerCount).toBe(0);
    // Soonest first: Thanksgiving 2026 (Nov 26) comes before Black Friday (Nov 27).
    expect(dir.dated.map((h) => h.slug).slice(0, 2)).toEqual(["thanksgiving", "black-friday"]);
    expect(dir.dated.find((h) => h.slug === "black-friday")!.date).toBe("2026-11-27");
  });

  it("a holiday page lists the linked live coupons and deals, with this year's and next year's dates", async () => {
    const p = (await loadHolidayPage(db, "black-friday", now))!;
    expect(p.coupons.map((c) => c.title)).toEqual(["TEST FIXTURE 10% off tents"]);
    expect(p.deals.map((d) => d.slug)).toEqual(["tent-deal"]);
    expect(p.dates).toEqual([
      { year: 2026, date: "2026-11-27" },
      { year: 2027, date: "2027-11-26" },
    ]);
    expect(p.upcoming.some((u) => u.slug === "black-friday")).toBe(false);
    expect(await loadHolidayPage(db, "not-a-holiday", now)).toBeNull();
  });

  it("special discount pages list only offers marked for that audience", async () => {
    const s = await loadAudiencePage(db, "student", now);
    expect(s.coupons.map((c) => c.title)).toEqual(["TEST FIXTURE 10% off tents"]);
    expect(s.deals).toEqual([]);
    const m = await loadAudiencePage(db, "military", now);
    expect(m.coupons).toEqual([]);
    expect(m.deals.map((d) => d.slug)).toEqual(["cheap-deal"]);
  });

  it("the database validator rejects unknown occasions and audiences", async () => {
    const bad = (extra: object) =>
      db.collection("deals").updateOne({ slug: "book-deal" }, { $set: extra });
    await expect(bad({ occasions: ["not-a-holiday"] })).rejects.toSatisfy(isValidationError);
    await expect(bad({ audiences: ["teachers"] })).rejects.toSatisfy(isValidationError);
  });
});

describe("deal search", () => {
  it("finds live deals by title or product name, matching the query literally", async () => {
    const r = (await searchSite(db, "tent-deal", 1, now))!;
    expect(r.deals.map((d) => d.slug)).toEqual(["tent-deal"]);
    const p = (await searchSite(db, "fixture product cheap", 1, now))!;
    expect(p.deals.map((d) => d.slug)).toEqual(["cheap-deal"]);
    // Regex characters are escaped; ended and hidden-store deals are never returned.
    expect((await searchSite(db, "tent.deal", 1, now))!.deals).toEqual([]);
    expect((await searchSite(db, "ended-deal", 1, now))!.deals).toEqual([]);
    expect((await searchSite(db, "hidden-store", 1, now))!.deals).toEqual([]);
  });
});
