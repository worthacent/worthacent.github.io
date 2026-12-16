/**
 * Phase 6: deal filters, SEO, holiday calendar view, request-time expiry and
 * the import columns for occasions and audiences. Pure functions only.
 */
import { describe, expect, it } from "vitest";
import {
  DEFAULT_DEAL_FILTERS,
  dealFiltersQuery,
  isFilteredDeals,
  parseDealFilters,
  priceBucket,
  withDealFilters,
  type DealFilters,
} from "@/features/deal-pages/filters";
import {
  audienceDescription,
  audiencePath,
  dealDescription,
  dealProductJsonLd,
  dealsCanonical,
  dealTitle,
  holidayAnswer,
  holidayDescription,
  holidayFaqJsonLd,
  holidayTitle,
  longDate,
} from "@/features/deal-pages/seo";
import { holidayDirectory, holidayPageShell, holidaySummaries } from "@/features/deal-pages/holiday-view";
import { atRequestTime } from "@/features/deal-pages/view";
import type { DealPageData } from "@/features/deal-pages/types";
import { isOccasionSlug, OCCASION_SLUGS } from "@/features/occasions/model";
import { parseCoupon, parseDeal } from "@/features/import/rows";

const f = (change: Partial<DealFilters> = {}): DealFilters => ({ ...DEFAULT_DEAL_FILTERS, ...change });

describe("deal filters (one URL per view)", () => {
  it("parses valid values and defaults", () => {
    expect(parseDealFilters({})).toEqual(DEFAULT_DEAL_FILTERS);
    expect(parseDealFilters({ store: "alpha", category: "gear", price: "25-50", discount: "50", sort: "price-low", page: "3" })).toEqual({
      store: "alpha",
      category: "gear",
      price: "25-50",
      discount: 50,
      sort: "price-low",
      page: 3,
    });
    // Unknown parameter names are ignored, explicit defaults accepted.
    expect(parseDealFilters({ utm_source: "x", sort: "latest", page: "1" })).toEqual(DEFAULT_DEAL_FILTERS);
  });

  it("rejects every value outside the fixed lists (not found, never another listing)", () => {
    for (const sp of [
      { store: "Bad Slug" },
      { category: "../x" },
      { price: "cheap" },
      { discount: "33" },
      { discount: "050" },
      { sort: "random" },
      { page: "0" },
      { page: "1.5" },
      { page: "501" },
      { page: "-1" },
    ]) {
      expect(parseDealFilters(sp)).toBeNull();
    }
  });

  it("writes parameters in one fixed order with defaults omitted, and round-trips", () => {
    expect(dealFiltersQuery(DEFAULT_DEAL_FILTERS)).toBe("");
    const all = f({ page: 2, sort: "ending", discount: 25, price: "under-25", category: "gear", store: "alpha" });
    expect(dealFiltersQuery(all)).toBe("?store=alpha&category=gear&price=under-25&discount=25&sort=ending&page=2");
    expect(parseDealFilters(Object.fromEntries(new URLSearchParams(dealFiltersQuery(all))))).toEqual(all);
  });

  it("any change other than the page returns to page 1", () => {
    expect(withDealFilters(f({ page: 4 }), { sort: "discount" }).page).toBe(1);
    expect(withDealFilters(f({ page: 4 }), { page: 5 }).page).toBe(5);
    expect(isFilteredDeals(f({ sort: "discount", page: 3 }))).toBe(false);
    expect(isFilteredDeals(f({ price: "200-plus" }))).toBe(true);
    expect(priceBucket("200-plus")).toMatchObject({ min: 20_000, max: undefined });
  });

  it("filtered and re-sorted views are noindex and canonical to /deals/", () => {
    expect(dealsCanonical(f())).toEqual({ path: "/deals/", noindex: false });
    expect(dealsCanonical(f({ page: 3 }))).toEqual({ path: "/deals/?page=3", noindex: false });
    expect(dealsCanonical(f({ sort: "discount" }))).toEqual({ path: "/deals/", noindex: true });
    expect(dealsCanonical(f({ store: "alpha", page: 2 }))).toEqual({ path: "/deals/", noindex: true });
  });
});

function pageData(over: Partial<DealPageData["deal"]> = {}): DealPageData {
  return {
    deal: {
      id: "Dl1",
      publicId: "Dl1",
      slug: "test-deal",
      title: "Test headphones",
      productName: "Test headphones model X",
      store: { id: "s1", name: "Test Store", slug: "test-store" },
      image: { kind: "placeholder", seed: 1 },
      images: [],
      currency: "USD",
      saleMinor: 8_999,
      originalMinor: 14_999,
      discountPercent: 40,
      amountOffMinor: 6_000,
      labels: [],
      publishedAt: "2026-12-10T00:00:00.000Z",
      expiresAt: "2026-12-20T00:00:00.000Z",
      state: "active",
      ...over,
    },
    store: { name: "Test Store", slug: "test-store", publicId: "St1" },
    coupon: { offerId: "Cp1", title: "Test coupon", hasCode: true, verification: "unverified" },
    categories: [],
    occasions: [],
    relatedDeals: [],
    relatedStores: [],
  };
}

describe("deal page SEO", () => {
  it("titles and descriptions use stored prices only", () => {
    expect(dealTitle(pageData())).toBe("Test headphones for $89.99 at Test Store");
    expect(dealTitle(pageData({ saleMinor: undefined }))).toBe("Test headphones at Test Store");
    expect(dealDescription(pageData())).toBe("Test headphones at Test Store. Listed at $89.99, down from $149.99 (40% off).");
    expect(dealDescription(pageData({ state: "expired" }))).toMatch(/^This Test Store deal has ended\./);
  });

  it("Product + Offer only for a live deal with a price; no ratings or reviews", () => {
    const ld = dealProductJsonLd(pageData(), "https://www.worthacent.example") as { offers: Record<string, unknown> } & Record<string, unknown>;
    expect(ld.offers).toMatchObject({ price: "89.99", priceCurrency: "USD", priceValidUntil: "2026-12-20", url: "https://www.worthacent.example/deal/test-deal/" });
    expect(JSON.stringify(ld)).not.toMatch(/aggregateRating|review/i);
    expect(dealProductJsonLd(pageData({ state: "expired" }), "https://x.example")).toBeNull();
    expect(dealProductJsonLd(pageData({ saleMinor: undefined }), "https://x.example")).toBeNull();
  });

  it("at request time an ended deal becomes expired, loses its coupon, and ended related deals are dropped", () => {
    const data = { ...pageData(), relatedDeals: [{ ...pageData().deal, slug: "old", expiresAt: "2026-12-01T00:00:00.000Z" }, { ...pageData().deal, slug: "live" }] };
    const later = atRequestTime(data, new Date("2026-12-21T00:00:00Z"));
    expect(later.deal.state).toBe("expired");
    expect(later.coupon).toBeNull();
    expect(later.relatedDeals).toEqual([]);
    const before = atRequestTime(data, new Date("2026-12-15T00:00:00Z"));
    expect(before.deal.state).toBe("active");
    expect(before.coupon).not.toBeNull();
    expect(before.relatedDeals.map((d) => d.slug)).toEqual(["live"]);
  });
});

describe("holiday calendar view", () => {
  const dec16 = new Date("2026-12-16T17:00:00Z");

  it("uses the soonest upcoming date per occasion (US Eastern), seasons without a date", () => {
    const all = holidaySummaries(dec16, new Map([["christmas", 3]]));
    expect(all.find((h) => h.slug === "christmas")).toMatchObject({ date: "2026-12-25", offerCount: 3 });
    expect(all.find((h) => h.slug === "black-friday")!.date).toBe("2027-11-26");
    expect(all.find((h) => h.slug === "back-to-school")).toMatchObject({ kind: "season", offerCount: 0 });
    expect(all.find((h) => h.slug === "back-to-school")!.date).toBeUndefined();
  });

  it("the directory lists dated occasions soonest first, then seasons", () => {
    const dir = holidayDirectory(dec16, new Map());
    expect(dir.dated.map((h) => h.slug).slice(0, 3)).toEqual(["christmas", "new-years-eve", "new-years-day"]);
    expect(dir.seasons.every((h) => h.kind === "season")).toBe(true);
    expect(dir.dated.length + dir.seasons.length).toBe(OCCASION_SLUGS.length);
  });

  it("a page shell has this year's and next year's dates and other upcoming dates; unknown slugs are null", () => {
    const s = holidayPageShell("independence-day", new Date("2027-01-10T12:00:00Z"), new Map())!;
    expect(s.dates).toEqual([
      { year: 2027, date: "2027-07-04", observed: "2027-07-05" },
      { year: 2028, date: "2028-07-04" },
    ]);
    expect(s.upcoming).toHaveLength(6);
    expect(s.upcoming.some((u) => u.slug === "independence-day")).toBe(false);
    expect(holidayPageShell("nope", dec16, new Map())).toBeNull();
  });

  it("answers and FAQ come from the calculated dates only", () => {
    const s = holidayPageShell("independence-day", new Date("2027-01-10T12:00:00Z"), new Map())!;
    expect(holidayAnswer(s)).toBe("In 2027, Independence Day falls on Sunday, July 4, 2027. The federal holiday is observed on Monday, July 5, 2027.");
    const faq = holidayFaqJsonLd(s) as { mainEntity: { name: string }[] };
    expect(faq.mainEntity.map((q) => q.name)).toEqual(["When is Independence Day in 2027?", "When is Independence Day in 2028?"]);
    const season = holidayPageShell("back-to-school", dec16, new Map())!;
    expect(holidayAnswer(season)).toMatch(/^Back-to-School is summer shopping season/);
    expect(holidayFaqJsonLd(season)).toBeNull();
    expect(longDate("2026-11-27")).toBe("Friday, November 27, 2026");
  });

  it("titles never promise offers a page does not have", () => {
    const h = holidaySummaries(dec16, new Map()).find((x) => x.slug === "christmas")!;
    expect(holidayTitle(h)).toBe("Christmas 2026: Date & Shopping Guide");
    expect(holidayTitle({ ...h, offerCount: 4 })).toBe("Christmas 2026 Coupons & Deals");
    expect(holidayDescription(h)).toBe("Christmas is on Friday, December 25, 2026. See the date and other upcoming shopping events.");
  });
});

describe("special discount pages", () => {
  it("paths follow §9 and descriptions never claim offers that do not exist", () => {
    expect(audiencePath("student")).toBe("/student-discounts/");
    expect(audiencePath("military")).toBe("/military-discounts/");
    expect(audienceDescription("student", 0)).toMatch(/will be listed here once/);
    expect(audienceDescription("military", 2)).toMatch(/^2 live offers for military members and veterans/);
  });
});

describe("occasions and audiences in the import tool", () => {
  const coupon = { store_slug: "s", title: "T", status: "draft", offer_type: "free_shipping" };
  const deal = { store_slug: "s", title: "T", product_name: "P", destination_url: "https://shop.example/p", status: "draft" };
  const NOW = new Date("2026-12-16T12:00:00Z");

  it("accepts calendar slugs and the two audiences, de-duplicated", () => {
    const r = parseCoupon({ ...coupon, occasions: "black-friday|cyber-monday|black-friday", audiences: "student" }, NOW);
    expect(r.ok && [r.value.occasions, r.value.audiences]).toEqual([["black-friday", "cyber-monday"], ["student"]]);
    const d = parseDeal({ ...deal, audiences: "military|student" }, NOW);
    expect(d.ok && d.value.audiences).toEqual(["military", "student"]);
    expect(d.ok && d.value.occasions).toEqual([]);
  });

  it("rejects unknown occasions and audiences", () => {
    const r = parseCoupon({ ...coupon, occasions: "national-pizza-day" }, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.field)).toEqual(["occasions"]);
    const d = parseDeal({ ...deal, audiences: "teachers" }, NOW);
    expect(d.ok).toBe(false);
    expect(isOccasionSlug("christmas")).toBe(true);
    expect(isOccasionSlug("Christmas")).toBe(false);
  });
});
