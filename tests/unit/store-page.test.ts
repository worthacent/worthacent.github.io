/** Phase 4 pure logic: store page view rules, SEO, outbound click rules, anonymous session cookie. */
import { describe, expect, it } from "vitest";
import { sampleStoreData } from "@/app/dev/store/_preview/fixtures";
import { isOfferActive, productionStoreLinks, recommendedOrder, selectStorePageView, type StoreLinks } from "@/features/store-page/view";
import { storeCanonicalPath, storeJsonLd, storeMetadata, storeTitle } from "@/features/store-page/seo";
import type { StorePageData } from "@/features/store-page/types";
import { isCountableClick } from "@/features/outbound/service";
import {
  anonymousSessionCookie,
  isValidAnonymousSessionId,
  newAnonymousSessionId,
  readAnonymousSessionId,
} from "@/lib/security/anonymous-session";
import { ROUTES, isRouteShown } from "@/config/navigation";

const NOW = new Date("2026-12-15T12:00:00Z");
const LINKS: StoreLinks = productionStoreLinks({ slug: "a-sample-store", publicId: "SmplStore001" });
const view = (data: StorePageData) => selectStorePageView(data, { now: NOW, links: LINKS });

describe("store page view", () => {
  const v = view(sampleStoreData(NOW));
  const all = [v.best!, ...v.verified, ...v.other, ...v.codelessOffers];

  it("puts the admin-featured offer first as Today's best offer, and lists it only once", () => {
    expect(v.best?.offerId).toBe("SmplOffer001");
    expect(all.filter((o) => o.offerId === "SmplOffer001")).toHaveLength(1);
    expect(new Set(all.map((o) => o.offerId)).size).toBe(all.length);
  });

  it("separates currently verified codes from other codes and code-less deals", () => {
    expect(v.verified.map((o) => o.state)).toEqual(["verified", "verified"]);
    expect(v.other.map((o) => o.state)).toEqual(["stale", "unverified", "failed"]);
    expect(v.codelessOffers.every((o) => !o.hasCode)).toBe(true);
    expect(v.expired.map((o) => o.state)).toEqual(["expired"]);
  });

  it("counts only real records and never compares percent with dollar discounts", () => {
    expect(v.stats).toMatchObject({ active: 9, codes: 6, deals: 3, verified: 4, bestPercent: 20, bestAmount: { amountMinor: 1500, currency: "USD" } });
    expect(v.answer).toContain("The best verified discounts are 20% off and $15 off.");
    expect(v.answer).toContain("4 were verified within the last 30 days.");
  });

  it("shows a success rate only with enough trusted records", () => {
    expect(v.best?.successRate).toEqual({ percent: 83, successes: 5, sample: 6 });
    expect(v.verified.every((o) => o.successRate === undefined)).toBe(true);
  });

  it("builds Show Code links to the reveal URL and outbound links to /out/", () => {
    expect(v.best).toMatchObject({ revealHref: "/store/a-sample-store/?offer=SmplOffer001", outHref: "/out/c/SmplOffer001/" });
    expect(v.deals[0].outHref).toBe("/out/d/SmplDeal0001/");
    expect(v.visitHref).toBe("/out/s/SmplStore001/");
  });

  it("drops offers that expired after the data was cached", () => {
    const data = sampleStoreData(NOW);
    const later = new Date(NOW.getTime() + 3 * 86_400_000); // SAMPLENEW expires after 2 days
    const lv = selectStorePageView(data, { now: later, links: LINKS });
    expect([...lv.verified, ...lv.other].some((o) => o.offerId === "SmplOffer005")).toBe(false);
    expect(isOfferActive({ expiresAt: NOW.toISOString() }, NOW)).toBe(false);
    expect(isOfferActive({ startsAt: new Date(NOW.getTime() + 1).toISOString() }, NOW)).toBe(false);
  });

  it("orders featured, ranked verified, stale, unverified, then failed offers", () => {
    const order = recommendedOrder(all, NOW, 30).map((o) => o.state);
    const rank = { verified: 0, stale: 1, unverified: 2, failed: 3, expired: 4 } as const;
    const rest = order.slice(1).map((s) => rank[s]);
    expect(rest).toEqual([...rest].sort((a, b) => a - b));
  });

  it("states the empty case plainly, without a month in the H1", () => {
    const e = view(sampleStoreData(NOW, true));
    expect(e.h1).toBe("A-Sample Store Coupon Codes & Promo Codes");
    expect(e.answer).toBe(
      "There are no active A-Sample Store coupon codes or deals on WorthACent right now. This page lists only offers we have published, each with its verification status.",
    );
    expect(e.best).toBeUndefined();
    expect(e.stats).toEqual({ active: 0, codes: 0, deals: 0, verified: 0 });
    expect(v.h1).toBe("A-Sample Store Coupon Codes & Promo Codes — December 2026");
  });

  it("answers FAQs from the records, and separates feedback from verification", () => {
    expect(v.faqs.map((f) => f.question)).toEqual([
      "Does A-Sample Store have a coupon code right now?",
      "How do I use A-Sample Store promo codes?",
      "Are the A-Sample Store coupons on WorthACent verified?",
      "What is A-Sample Store's official website?",
    ]);
    expect(v.faqs[0].answer).toContain("6 active A-Sample Store coupon codes, and 3 of them were verified within the last 30 days");
    expect(v.faqs[2].answer).toContain("never count as verification");
  });

  it("lists activity from trusted records only, linking active offers to their reveal", () => {
    expect(v.activity.length).toBeGreaterThan(0);
    expect(v.activity[0]).toMatchObject({ text: "Checked by the WorthACent team: working", revealHref: "/store/a-sample-store/?offer=SmplOffer001" });
    expect(v.activity.some((a) => a.text.startsWith("Shopper feedback"))).toBe(false);
  });
});

describe("store page SEO", () => {
  const v = view(sampleStoreData(NOW));
  const og = { siteName: "WorthACent" };

  it("canonicalizes every store URL, including reveal URLs, to the clean path once indexable", () => {
    expect(storeCanonicalPath("nike")).toBe("/store/nike/");
    const m = storeMetadata(v, { monthYear: "December 2026", indexable: true, siteUrl: "https://worthacent.com", defaultOpenGraph: og });
    expect(m.alternates?.canonical).toBe("https://worthacent.com/store/a-sample-store/");
    expect(m.title).toBe("A-Sample Store Coupon Codes & Promo Codes (December 2026)");
    expect(String(m.description).length).toBeLessThanOrEqual(160);
  });

  it("emits no canonical before launch (D-053)", () => {
    const m = storeMetadata(v, { monthYear: "December 2026", indexable: false, siteUrl: "https://worthacent.com", defaultOpenGraph: og });
    expect(m.alternates).toBeUndefined();
    expect(storeTitle("Nike", 0, "December 2026")).toBe("Nike Coupon Codes & Promo Codes");
  });

  it("builds BreadcrumbList and FAQPage JSON-LD from the page's own content, with no ratings or offers", () => {
    const ld = storeJsonLd(v, "https://worthacent.com");
    expect(ld.map((d) => (d as { "@type": string })["@type"])).toEqual(["BreadcrumbList", "FAQPage"]);
    const json = JSON.stringify(ld);
    expect(json).not.toMatch(/AggregateRating|"Offer"|Review|SAMPLE20/);
    expect(json).toContain(v.faqs[0].answer.slice(0, 40));
  });
});

describe("outbound click rules", () => {
  const h = (init: Record<string, string>) => new Headers(init);
  const UA = "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36";
  it("counts real browser clicks only", () => {
    expect(isCountableClick(h({ "user-agent": UA }))).toBe(true);
    expect(isCountableClick(h({}))).toBe(false);
    expect(isCountableClick(h({ "user-agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" }))).toBe(false);
    expect(isCountableClick(h({ "user-agent": UA, "sec-purpose": "prefetch;prerender" }))).toBe(false);
    expect(isCountableClick(h({ "user-agent": UA, purpose: "prefetch" }))).toBe(false);
  });
});

describe("anonymous session cookie", () => {
  it("is random, well-formed, HttpOnly and SameSite=Lax", () => {
    const a = newAnonymousSessionId();
    expect(isValidAnonymousSessionId(a)).toBe(true);
    expect(a).not.toBe(newAnonymousSessionId());
    expect(anonymousSessionCookie(a, true)).toBe(`wac_sid=${a}; Path=/; Max-Age=15552000; HttpOnly; SameSite=Lax; Secure`);
    expect(anonymousSessionCookie(a, false)).not.toContain("Secure");
  });
  it("reads only a well-formed value", () => {
    const a = newAnonymousSessionId();
    expect(readAnonymousSessionId(`x=1; wac_sid=${a}; y=2`)).toBe(a);
    expect(readAnonymousSessionId("wac_sid=short")).toBeUndefined();
    expect(readAnonymousSessionId(null)).toBeUndefined();
  });
});

describe("route availability after Phase 6", () => {
  it("shows store, directory, category, search, deal, holiday, review and account pages (Phase 7)", () => {
    expect(isRouteShown("store")).toBe(true);
    expect(ROUTES.stores.available && ROUTES.storesLetter.available && ROUTES.category.available && ROUTES.subcategory.available && ROUTES.search.available).toBe(true);
    expect(ROUTES.deals.available && ROUTES.deal.available && ROUTES.holidays.available && ROUTES.holiday.available).toBe(true);
    expect(ROUTES.account.available && ROUTES.storeReviews.available).toBe(true);
    // Phase 8E (D-081): content routes exist and answer 404 until a genuine article is published.
    expect(ROUTES.blog.available && ROUTES.blogPost.available && ROUTES.research.available && ROUTES.author.available).toBe(true);
    expect(ROUTES.privacy.available).toBe(false);
  });
});
