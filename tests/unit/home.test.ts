/** Homepage pure logic: ranking, labels, visibility rules, structured data, image allowlist. */
import { describe, expect, it } from "vitest";
import { rankOffers, rankWithinGroup, rankingGroup, recencyScore, restrictionPenalty, type RankCandidate, type RankingConfig } from "@/features/home/ranking";
import { ACTIVITY_LABELS, activityTone, discountHeadline, formatCount, offerShortLabel, restrictionLine, truncateAtWord } from "@/features/home/labels";
import { selectHomeView } from "@/features/home/view";
import { homeJsonLd, jsonLdString } from "@/features/home/jsonld";
import { DEFAULT_HOMEPAGE_SETTINGS, homepageSettingsSchema } from "@/features/home/settings";
import { APPROVED_IMAGE_HOSTS, isApprovedImageUrl } from "@/config/images";
import { HOW_WE_VERIFY_APPROVED, howWeVerifyContent } from "@/config/how-we-verify";
import { emptyFixtures, homeFixtures, SAMPLE_STORES } from "@/app/dev/home/_preview/fixtures";

const NOW = Date.parse("2026-12-14T12:00:00Z");
const DAY = 86_400_000;
const config: RankingConfig = {
  groupOrder: ["percent", "fixed", "free_shipping", "bogo", "other"],
  weights: { value: 0.5, recency: 0.3, restrictions: 0.15, featured: 0.05 },
  staleAfterDays: 30,
};
const cand = (key: string, extra: Partial<RankCandidate> = {}): RankCandidate => ({
  key,
  storeKey: `store-${key}`,
  offerType: "percent",
  discount: { unit: "percent", value: 10 },
  hasMinSpend: false,
  appliesTo: "storewide",
  hasEligibility: false,
  lastSuccessAt: NOW - DAY,
  featured: false,
  ...extra,
});

describe("ranking", () => {
  it("groups by unit; fixed amounts per currency", () => {
    expect(rankingGroup(cand("a")).key).toBe("percent");
    expect(rankingGroup({ offerType: "fixed", discount: { unit: "amount", amountMinor: 500, currency: "USD" } }).key).toBe("fixed:USD");
    expect(rankingGroup({ offerType: "free_shipping" }).base).toBe("free_shipping");
    expect(rankingGroup({ offerType: "bogo" }).base).toBe("bogo");
    expect(rankingGroup({ offerType: "sale" }).base).toBe("other");
  });

  it("penalizes restrictions, capped at 1", () => {
    expect(restrictionPenalty({ hasMinSpend: false, appliesTo: "storewide", hasEligibility: false })).toBe(0);
    expect(restrictionPenalty({ hasMinSpend: true, appliesTo: "specific", hasEligibility: true })).toBe(1);
    expect(restrictionPenalty({ hasMinSpend: true, appliesTo: "unknown", hasEligibility: false })).toBe(0.5);
  });

  it("scores recency from 1 (now) to 0 (stale or never verified)", () => {
    expect(recencyScore(NOW, NOW, 30)).toBe(1);
    expect(recencyScore(NOW - 15 * DAY, NOW, 30)).toBeCloseTo(0.5);
    expect(recencyScore(NOW - 40 * DAY, NOW, 30)).toBe(0);
    expect(recencyScore(undefined, NOW, 30)).toBe(0);
  });

  it("ranks a larger value first within a group, other things equal", () => {
    const out = rankWithinGroup([cand("small", { discount: { unit: "percent", value: 10 } }), cand("big", { discount: { unit: "percent", value: 40 } })], config, NOW);
    expect(out.map((c) => c.key)).toEqual(["big", "small"]);
  });

  it("lets a restriction-free, recently verified offer beat a slightly bigger restricted one", () => {
    const restricted = cand("restricted", { discount: { unit: "percent", value: 25 }, hasMinSpend: true, appliesTo: "specific", lastSuccessAt: NOW - 25 * DAY });
    const clean = cand("clean", { discount: { unit: "percent", value: 20 }, lastSuccessAt: NOW });
    expect(rankWithinGroup([restricted, clean], config, NOW)[0]!.key).toBe("clean");
  });

  it("never compares percent with dollar amounts: groups are merged round-robin", () => {
    const pct = [cand("p1", { discount: { unit: "percent", value: 50 } }), cand("p2", { discount: { unit: "percent", value: 40 } })];
    const usd = [cand("f1", { offerType: "fixed", discount: { unit: "amount", amountMinor: 100, currency: "USD" } })];
    const ship = [cand("s1", { offerType: "free_shipping", discount: undefined })];
    const out = rankOffers([...pct, ...usd, ...ship], [], config, { limit: 4, now: NOW });
    expect(out.map((c) => c.key)).toEqual(["p1", "f1", "s1", "p2"]);
  });

  it("puts pinned offers first and shows at most one offer per store", () => {
    const pinned = cand("pin", { storeKey: "S", discount: { unit: "percent", value: 5 } });
    const sameStore = cand("same", { storeKey: "S", discount: { unit: "percent", value: 90 } });
    const other = cand("other", { discount: { unit: "percent", value: 20 } });
    const out = rankOffers([sameStore, other], [pinned], config, { limit: 6, now: NOW });
    expect(out.map((c) => c.key)).toEqual(["pin", "other"]);
  });

  it("respects the limit and the configured group order", () => {
    const out = rankOffers(
      [cand("p", {}), cand("b", { offerType: "bogo", discount: undefined })],
      [],
      { ...config, groupOrder: ["bogo", "percent", "fixed", "free_shipping", "other"] },
      { limit: 1, now: NOW },
    );
    expect(out.map((c) => c.key)).toEqual(["b"]);
  });
});

describe("labels", () => {
  it("builds headlines only from stored values", () => {
    expect(discountHeadline("percent", { unit: "percent", value: 20 })).toBe("20% OFF");
    expect(discountHeadline("percent", { unit: "percent", value: 12.5 })).toBe("12.5% OFF");
    expect(discountHeadline("fixed", { unit: "amount", amountMinor: 1500, currency: "USD" })).toBe("$15 OFF");
    expect(discountHeadline("fixed", { unit: "amount", amountMinor: 1550, currency: "USD" })).toBe("$15.50 OFF");
    expect(discountHeadline("free_shipping")).toBe("FREE SHIPPING");
    expect(discountHeadline("bogo")).toBe("BUY 1 GET 1");
    expect(discountHeadline("other")).toBe("OFFER");
    expect(offerShortLabel("percent", { unit: "percent", value: 20 })).toBe("20% off");
    expect(offerShortLabel("free_shipping")).toBe("Free shipping");
  });

  it("shows the most important restriction", () => {
    expect(restrictionLine({ minSpend: { amountMinor: 5000, currency: "USD" }, appliesTo: "specific", eligibility: "New customers" })).toBe("Min. spend $50");
    expect(restrictionLine({ appliesTo: "specific", eligibility: "New customers only" })).toBe("New customers only");
    expect(restrictionLine({ appliesTo: "specific" })).toBe("Selected items only");
    expect(restrictionLine({ appliesTo: "storewide" })).toBeUndefined();
  });

  it("keeps verification, feedback and new offers in separate, clearly worded families", () => {
    for (const [kind, l] of Object.entries(ACTIVITY_LABELS)) {
      if (kind.startsWith("feedback_")) {
        expect(l.family).toBe("feedback");
        expect(l.text).toMatch(/not a verification/);
      }
      if (kind === "offer_added" || kind === "submission_approved") {
        expect(l.family).toBe("new");
        expect(l.text).toMatch(/not verified yet/);
      }
      if (l.family === "verification") expect(l.text).not.toMatch(/feedback/i);
    }
  });

  it("formats counts exactly below one million and never rounds up", () => {
    expect(formatCount(9999)).toEqual({ short: "9,999", exact: "9,999" });
    expect(formatCount(12_870)).toEqual({ short: "12,870", exact: "12,870" });
    expect(formatCount(999_999).short).toBe("999,999");
    expect(formatCount(1_299_999)).toEqual({ short: "1.2M", exact: "1,299,999" });
    expect(formatCount(2_500_000).short).toBe("2.5M");
  });

  it("uses semantic tones: green success, red failure, blue feedback, gray new", () => {
    expect(activityTone("team_check_worked")).toBe("success");
    expect(activityTone("merchant_confirmed")).toBe("success");
    expect(activityTone("shopper_report_worked")).toBe("success");
    expect(activityTone("team_check_failed")).toBe("danger");
    expect(activityTone("merchant_reported_failed")).toBe("danger");
    expect(activityTone("shopper_report_failed")).toBe("danger");
    expect(activityTone("feedback_worked")).toBe("info");
    expect(activityTone("feedback_failed")).toBe("info");
    expect(activityTone("offer_added")).toBe("neutral");
    expect(activityTone("submission_approved")).toBe("neutral");
  });

  it("truncates at a word boundary", () => {
    expect(truncateAtWord("short", 10)).toBe("short");
    expect(truncateAtWord("The quick brown fox jumps over", 16)).toBe("The quick brown…");
    expect(truncateAtWord("Supercalifragilistic", 10)).toBe("Supercali…");
  });
});

describe("section visibility (selectHomeView)", () => {
  const now = new Date(NOW);
  const opts = { now, howWeVerifyApproved: false, azDirectoryAvailable: false };

  it("hides every data section when there is no data (production with an empty database)", () => {
    const v = selectHomeView(emptyFixtures(now), opts);
    expect(v).toMatchObject({
      chips: null,
      activity: null,
      stats: null,
      popularStores: null,
      bestCoupons: null,
      categories: null,
      hottestPicks: null,
      latestDeals: null,
      reviews: null,
      guides: null,
      howWeVerify: null,
      azDirectory: false,
    });
  });

  it("shows sections that meet their thresholds (fixtures)", () => {
    const v = selectHomeView(homeFixtures(now), { ...opts, howWeVerifyApproved: true, azDirectoryAvailable: true });
    expect(v.popularStores?.length).toBeGreaterThanOrEqual(DEFAULT_HOMEPAGE_SETTINGS.thresholds.popularStores);
    expect(v.bestCoupons?.length).toBeGreaterThanOrEqual(DEFAULT_HOMEPAGE_SETTINGS.thresholds.bestCoupons);
    expect(v.hottestPicks).not.toBeNull();
    expect(v.latestDeals).not.toBeNull();
    expect(v.howWeVerify).toEqual({ staleAfterDays: 30, recheckFailedVoteThreshold: 3 });
    expect(v.azDirectory).toBe(true);
  });

  it("hides a section below its threshold", () => {
    const data = homeFixtures(now);
    data.thresholds = { ...data.thresholds, popularStores: data.popularStores.length + 1, reviews: data.reviews.length + 1 };
    const v = selectHomeView(data, opts);
    expect(v.popularStores).toBeNull();
    expect(v.reviews).toBeNull();
  });

  it("removes items that expired after the data was cached", () => {
    const data = homeFixtures(now);
    data.thresholds = { ...data.thresholds, bestCoupons: 1 };
    data.bestCoupons = data.bestCoupons.map((c) => ({ ...c, expiresAt: new Date(NOW - 1000).toISOString() }));
    expect(selectHomeView(data, opts).bestCoupons).toBeNull();
  });

  it("drops zero and non-integer statistics; hides the band when none remain", () => {
    const data = emptyFixtures(now);
    data.stats = [
      { key: "activeCoupons", label: "Active coupons", value: 0 },
      { key: "verifiedCoupons", label: "Verified", value: 3 },
    ];
    expect(selectHomeView(data, opts).stats?.tiles.map((t) => t.key)).toEqual(["verifiedCoupons"]);
    data.stats = [{ key: "activeCoupons", label: "Active coupons", value: 0 }];
    expect(selectHomeView(data, opts).stats).toBeNull();
  });

  it("hides categories without enough stores", () => {
    const data = homeFixtures(now);
    data.thresholds = { ...data.thresholds, categoryStores: 1000 };
    expect(selectHomeView(data, opts).categories).toBeNull();
  });
});

describe("fixtures: one consistent source", () => {
  const d = homeFixtures(new Date(NOW));
  it("shows the same numbers for a store in every section", () => {
    const seen = new Map<string, string>();
    const cards = [...d.popularStores, ...d.featuredMerchants, ...d.categories.flatMap((c) => c.stores)];
    for (const c of cards) {
      const sig = `${c.activeCoupons}/${c.verifiedCoupons}/${c.bestOfferLabel ?? "-"}/${c.lastVerifiedAt ?? "-"}`;
      if (seen.has(c.id)) expect(sig, c.name).toBe(seen.get(c.id));
      seen.set(c.id, sig);
      const src = SAMPLE_STORES.find((s) => `sample-store-${s.n}` === c.id)!;
      expect(c.activeCoupons).toBe(src.active);
      expect(c.verifiedCoupons).toBe(src.verified);
    }
    expect(d.categories.some((c) => c.stores.some((s) => d.popularStores.some((p) => p.id === s.id)))).toBe(true);
  });
  it("follows the production eligibility rules", () => {
    expect(d.popularStores.every((s) => s.verifiedCoupons > 0)).toBe(true);
    expect(d.categories.every((c) => c.stores.length >= d.thresholds.categoryStores && c.stores.every((s) => s.activeCoupons > 0))).toBe(true);
    for (const s of SAMPLE_STORES) {
      expect(s.verified).toBeLessThanOrEqual(s.active);
      if (s.verified === 0) expect(s.bestOffer).toBeUndefined();
    }
  });
  it("gives every deal a product icon that matches its title", () => {
    const iconFor: Record<string, RegExp> = { headphones: /headphones/, shirt: /jacket/, laptop: /laptop/, sofa: /sofa/, gift: /gift/, sparkles: /skincare/, backpack: /backpack/, coffee: /coffee/, lamp: /lamp/, watch: /watch/ };
    for (const deal of [...d.hottestPicks, ...d.latestDeals, ...d.trendingDeals]) {
      if (deal.image.kind !== "placeholder") continue;
      expect(deal.title).toMatch(iconFor[deal.image.icon!]!);
    }
  });
  it("includes long merchant names and several discount types", () => {
    expect(SAMPLE_STORES.some((s) => s.name.length > 40)).toBe(true);
    expect(new Set(d.bestCoupons.map((c) => c.offerType)).size).toBeGreaterThanOrEqual(5);
  });
});

describe("fixtures are clearly labelled synthetic data", () => {
  it("uses Sample names and reserved .example domains only", () => {
    const d = homeFixtures(new Date(NOW));
    for (const s of [...d.popularStores, ...d.chips]) {
      expect(s.name).toMatch(/^Sample /);
      if (s.domain) expect(s.domain).toMatch(/\.example$/);
    }
    for (const r of d.reviews) expect(r.reviewerName).toMatch(/^Sample /);
    expect(JSON.stringify(d)).not.toMatch(/"code"\s*:/);
  });
});

describe("structured data", () => {
  it("emits nothing until the canonical site URL is decided", () => {
    expect(homeJsonLd({ searchAvailable: false, linkedStores: [] })).toEqual([]);
  });
  it("emits Organization and WebSite; SearchAction and ItemList only when real", () => {
    const base = { siteUrl: "https://site.example/" };
    const off = homeJsonLd({ ...base, searchAvailable: false, linkedStores: [] });
    expect(off.map((o) => (o as { "@type": string })["@type"])).toEqual(["Organization", "WebSite"]);
    expect(JSON.stringify(off)).not.toContain("SearchAction");
    const on = homeJsonLd({ ...base, searchAvailable: true, linkedStores: [{ name: "A", path: "/store/a/" }] });
    expect(JSON.stringify(on)).toContain("SearchAction");
    expect(JSON.stringify(on)).toContain('"url":"https://site.example/store/a/"');
    expect(JSON.stringify(on)).not.toMatch(/Review|AggregateRating|Offer"/);
  });
  it("escapes < so data cannot close the script element", () => {
    expect(jsonLdString({ name: "</script><script>" })).not.toContain("<");
  });
});

describe("homepage settings", () => {
  it("defaults are valid and match D-044", () => {
    expect(homepageSettingsSchema.parse(DEFAULT_HOMEPAGE_SETTINGS)).toEqual(DEFAULT_HOMEPAGE_SETTINGS);
    expect(DEFAULT_HOMEPAGE_SETTINGS.thresholds).toMatchObject({ popularStores: 4, bestCoupons: 3, hottestPicks: 3, latestDeals: 3, reviews: 3 });
  });
  it("rejects more than 3 pinned offers and unknown keys", () => {
    const bad = structuredClone(DEFAULT_HOMEPAGE_SETTINGS);
    bad.ranking.pinnedOfferIds = ["aaaaaaaaaaaa", "bbbbbbbbbbbb", "cccccccccccc", "dddddddddddd"];
    expect(homepageSettingsSchema.safeParse(bad).success).toBe(false);
    expect(homepageSettingsSchema.safeParse({ ...DEFAULT_HOMEPAGE_SETTINGS, extra: 1 }).success).toBe(false);
  });
});

describe("approved image hosts (P3-6)", () => {
  it("is empty until the owner approves a source", () => {
    expect(APPROVED_IMAGE_HOSTS).toEqual([]);
    expect(isApprovedImageUrl("https://images.example/logo.png")).toBe(false);
  });
  it("accepts only https URLs on an exact approved host, without credentials or port", () => {
    const hosts = ["img.example"];
    expect(isApprovedImageUrl("https://img.example/a.png", hosts)).toBe(true);
    expect(isApprovedImageUrl("http://img.example/a.png", hosts)).toBe(false);
    expect(isApprovedImageUrl("https://evil.img.example/a.png", hosts)).toBe(false);
    expect(isApprovedImageUrl("https://img.example.evil.test/a.png", hosts)).toBe(false);
    expect(isApprovedImageUrl("https://u:p@img.example/a.png", hosts)).toBe(false);
    expect(isApprovedImageUrl("https://img.example:8443/a.png", hosts)).toBe(false);
  });
});

describe("How We Verify draft", () => {
  it("stays unapproved until the owner approves the wording", () => {
    expect(HOW_WE_VERIFY_APPROVED).toBe(false);
    expect(howWeVerifyContent().approved).toBe(false);
  });
  it("covers every status and every required topic", () => {
    const c = howWeVerifyContent();
    expect(c.statuses.map((s) => s.key)).toEqual(["verified", "stale", "failed", "unverified", "expired"]);
    expect(c.steps.map((s) => s.key)).toEqual(["team", "merchant", "evidence", "freshness", "feedback", "recheck"]);
    expect(c.limits.text).toMatch(/may not work for every shopper/);
    expect(c.intro).toMatch(/never mark a coupon as verified/);
  });
  it("takes its numbers from the current verification rules", () => {
    const text = JSON.stringify(howWeVerifyContent({ staleAfterDays: 14, recheckFailedVoteThreshold: 4 }));
    expect(text).toContain("14 days");
    expect(text).toContain("4 or more eligible, independent shoppers report");
    expect(text).not.toContain("30 days");
    expect(text).not.toMatch(/\b3 or more\b/);
  });
  it("counts only eligible, independent shoppers toward a recheck (D-060), with correct wording for a threshold of 1", () => {
    const recheck = (n: number) => howWeVerifyContent({ staleAfterDays: 30, recheckFailedVoteThreshold: n }).steps.find((s) => s.key === "recheck")!.text;
    expect(recheck(3)).toContain("3 or more eligible, independent shoppers report that it did not work");
    expect(recheck(3)).toContain("Each shopper counts once, and reports flagged as spam are not counted.");
    expect(recheck(1)).toContain("an eligible, independent shopper reports that it did not work");
  });
  it("makes no claim of automated or guaranteed testing", () => {
    const text = JSON.stringify(howWeVerifyContent()).toLowerCase();
    expect(text).not.toMatch(/automat|guarantee[sd]? (that|it)|every code is tested|hand-tested|100%/);
  });
});
