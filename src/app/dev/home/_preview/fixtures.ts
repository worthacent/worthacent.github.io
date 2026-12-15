import { DEFAULT_HOMEPAGE_SETTINGS } from "@/features/home/settings";
import type {
  ActivityEvent,
  CategoryTabData,
  CouponCardData,
  DealCardData,
  GuideCardData,
  HomeData,
  ReviewCardData,
  StoreCardData,
  StoreSummary,
} from "@/features/home/types";

/**
 * SYNTHETIC FIXTURES FOR THE DEVELOPMENT HOMEPAGE PREVIEW ONLY (D-046).
 * - Every merchant, deal, review and guide is labelled "Sample".
 * - Domains use the reserved ".example" TLD. No logos or product photos: logos
 *   fall back to initials and products use original generated visuals.
 * - Never written to MongoDB, never imported by production code (this folder
 *   is compiled only under `next dev`, see next.config.ts).
 *
 * ONE SOURCE (owner, Phase 3 review): every store appears with the same
 * numbers in every section. Store cards are built from SAMPLE_STORES only, and
 * sections follow the production eligibility rules:
 * - Popular verified stores: at least one currently verified coupon, featured
 *   first, then verified count (queries.ts loadStoreSections).
 * - Stores by category: stores of that category with at least one active
 *   coupon, most active coupons first (queries.ts loadCategories).
 * Times are relative to `now`, so the preview always looks current.
 */

const H = 3_600_000;
const D = 24 * H;

type SampleStore = {
  n: number;
  /** Most names are short; a few are long on purpose, to test wrapping and truncation. */
  name: string;
  category: string;
  active: number;
  verified: number;
  bestOffer?: string;
  /** Hours since the last successful verification. */
  lastVerifiedHoursAgo?: number;
  featuredOrder?: number;
};

const CATEGORIES = ["Fashion", "Electronics", "Health and Beauty", "Home and Garden", "Food and Drinks", "Travel", "Software"] as const;

/** The single source of sample merchants. Verified ≤ active; no best offer without a verified coupon. */
export const SAMPLE_STORES: readonly SampleStore[] = [
  { n: 1, name: "Sample Store 1", category: "Fashion", active: 9, verified: 3, bestOffer: "25% off", lastVerifiedHoursAgo: 2, featuredOrder: 1 },
  { n: 2, name: "Sample Store 2", category: "Electronics", active: 14, verified: 5, bestOffer: "$15 off", lastVerifiedHoursAgo: 5, featuredOrder: 2 },
  { n: 3, name: "Sample Store 3 Outdoor & Mountain Equipment Company", category: "Travel", active: 19, verified: 4, bestOffer: "Free shipping", lastVerifiedHoursAgo: 8, featuredOrder: 3 },
  { n: 4, name: "Sample Store 4", category: "Fashion", active: 5, verified: 2, bestOffer: "15% off", lastVerifiedHoursAgo: 20, featuredOrder: 4 },
  { n: 5, name: "Sample Store 5", category: "Electronics", active: 10, verified: 1, bestOffer: "$10 off", lastVerifiedHoursAgo: 30 },
  { n: 6, name: "Sample Store 6", category: "Fashion", active: 15, verified: 3, bestOffer: "Buy 1 get 1", lastVerifiedHoursAgo: 48 },
  { n: 7, name: "Sample Store 7", category: "Home and Garden", active: 20, verified: 4, bestOffer: "20% off", lastVerifiedHoursAgo: 12 },
  { n: 8, name: "Sample Store 8 International Beauty & Wellness Marketplace", category: "Health and Beauty", active: 6, verified: 2, bestOffer: "Free gift", lastVerifiedHoursAgo: 26 },
  { n: 9, name: "Sample Store 9", category: "Health and Beauty", active: 11, verified: 2, bestOffer: "10% off", lastVerifiedHoursAgo: 40 },
  { n: 10, name: "Sample Store 10", category: "Food and Drinks", active: 7, verified: 1, bestOffer: "$5 off", lastVerifiedHoursAgo: 70 },
  { n: 11, name: "Sample Store 11", category: "Software", active: 4, verified: 1, bestOffer: "30% off", lastVerifiedHoursAgo: 90 },
  { n: 12, name: "Sample Store 12", category: "Home and Garden", active: 8, verified: 0 },
  { n: 13, name: "Sample Store 13", category: "Fashion", active: 3, verified: 0 },
  { n: 14, name: "Sample Store 14", category: "Electronics", active: 12, verified: 2, bestOffer: "Free shipping", lastVerifiedHoursAgo: 60 },
  { n: 15, name: "Sample Store 15", category: "Electronics", active: 6, verified: 0 },
  { n: 16, name: "Sample Store 16", category: "Health and Beauty", active: 9, verified: 1, bestOffer: "20% off", lastVerifiedHoursAgo: 100 },
  { n: 17, name: "Sample Store 17", category: "Health and Beauty", active: 2, verified: 0 },
  { n: 18, name: "Sample Store 18", category: "Home and Garden", active: 5, verified: 1, bestOffer: "$20 off", lastVerifiedHoursAgo: 110 },
  { n: 19, name: "Sample Store 19", category: "Home and Garden", active: 4, verified: 0 },
  { n: 20, name: "Sample Store 20", category: "Food and Drinks", active: 6, verified: 0 },
  { n: 21, name: "Sample Store 21", category: "Food and Drinks", active: 3, verified: 1, bestOffer: "Free shipping", lastVerifiedHoursAgo: 130 },
  { n: 22, name: "Sample Store 22", category: "Food and Drinks", active: 2, verified: 0 },
  { n: 23, name: "Sample Store 23", category: "Travel", active: 8, verified: 1, bestOffer: "$25 off", lastVerifiedHoursAgo: 150 },
  { n: 24, name: "Sample Store 24", category: "Travel", active: 5, verified: 0 },
  { n: 25, name: "Sample Store 25", category: "Travel", active: 3, verified: 0 },
  { n: 26, name: "Sample Store 26", category: "Fashion", active: 4, verified: 1, bestOffer: "40% off", lastVerifiedHoursAgo: 160 },
  { n: 27, name: "Sample Store 27", category: "Software", active: 6, verified: 2, bestOffer: "50% off", lastVerifiedHoursAgo: 36 },
  { n: 28, name: "Sample Store 28", category: "Software", active: 3, verified: 0 },
];

function byNumber(n: number): SampleStore {
  const s = SAMPLE_STORES.find((x) => x.n === n);
  if (!s) throw new Error(`No sample store ${n}`);
  return s;
}

function store(n: number): StoreSummary {
  const s = byNumber(n);
  return { id: `sample-store-${n}`, name: s.name, slug: `sample-store-${n}`, domain: `sample-store-${n}.example` };
}

function storeCard(s: SampleStore, now: number): StoreCardData {
  return {
    ...store(s.n),
    activeCoupons: s.active,
    verifiedCoupons: s.verified,
    ...(s.verified > 0 && s.bestOffer ? { bestOfferLabel: s.bestOffer } : {}),
    ...(s.lastVerifiedHoursAgo !== undefined ? { lastVerifiedAt: new Date(now - s.lastVerifiedHoursAgo * H).toISOString() } : {}),
    featured: s.featuredOrder !== undefined,
  };
}

/** Same order as production loadStoreSections(). */
function rankStores(list: readonly SampleStore[]): SampleStore[] {
  return [...list].sort(
    (a, b) =>
      Number(b.featuredOrder !== undefined) - Number(a.featuredOrder !== undefined) ||
      (a.featuredOrder ?? 10_000) - (b.featuredOrder ?? 10_000) ||
      b.verified - a.verified ||
      (a.lastVerifiedHoursAgo ?? Infinity) - (b.lastVerifiedHoursAgo ?? Infinity) ||
      b.active - a.active,
  );
}

/** Each product type has ONE matching icon, so a placeholder never shows the wrong kind of product. */
const PRODUCTS = [
  { title: "wireless headphones", icon: "headphones", store: 2 },
  { title: "running jacket", icon: "shirt", store: 1 },
  { title: "13-inch laptop sleeve", icon: "laptop", store: 5 },
  { title: "linen sofa cover", icon: "sofa", store: 7 },
  { title: "gift set", icon: "gift", store: 4 },
  { title: "skincare bundle", icon: "sparkles", store: 8 },
  { title: "travel backpack", icon: "backpack", store: 3 },
  { title: "coffee grinder", icon: "coffee", store: 10 },
  { title: "desk lamp", icon: "lamp", store: 12 },
  { title: "smartwatch", icon: "watch", store: 14 },
] as const;

function deal(n: number, now: number, extra: Partial<DealCardData> = {}): DealCardData {
  const p = PRODUCTS[n % PRODUCTS.length];
  const original = 4_999 + ((n * 2_731) % 20_000);
  const sale = Math.round(original * (0.55 + ((n * 7) % 30) / 100));
  return {
    id: `sample-deal-${n}`,
    slug: `sample-deal-${n}`,
    title: `Sample deal ${n}: ${p.title} at a lower price`,
    productName: `Sample product ${n}: ${p.title}`,
    store: store(p.store),
    image: { kind: "placeholder", seed: n * 7, icon: p.icon },
    currency: "USD",
    saleMinor: sale,
    originalMinor: original,
    discountPercent: Math.floor(((original - sale) / original) * 100),
    labels: n % 4 === 0 ? ["Hot"] : n % 5 === 0 ? ["Editor's pick"] : [],
    publishedAt: new Date(now - n * 2.5 * H).toISOString(),
    expiresAt: new Date(now + (n + 3) * D).toISOString(),
    ...extra,
  };
}

export function homeFixtures(nowDate: Date): HomeData {
  const now = nowDate.getTime();
  const iso = (msAgo: number) => new Date(now - msAgo).toISOString();

  // 5 events (the default activity limit): one of each colour family, including a failure.
  const activity: ActivityEvent[] = [
    { id: "a1", kind: "team_check_worked", at: iso(18 * 60_000), store: store(1), offerTitle: "Sample coupon: 25% off your entire order", hasCode: true },
    { id: "a2", kind: "merchant_confirmed", at: iso(1.5 * H), store: store(2), offerTitle: "Sample coupon: $15 off orders over $75", hasCode: true },
    { id: "a3", kind: "feedback_worked", at: iso(3 * H), store: store(3), offerTitle: "Sample coupon: free standard shipping", hasCode: true },
    { id: "a4", kind: "offer_added", at: iso(5 * H), store: store(7), offerTitle: "Sample offer: seasonal sale", hasCode: false },
    { id: "a5", kind: "team_check_failed", at: iso(26 * H), store: store(4), offerTitle: "Sample coupon: 25% off outerwear", hasCode: true },
  ];

  // Different discount types; each store's best coupon matches its "Best:" label.
  const bestCoupons: CouponCardData[] = [
    { offerId: "SAMPLE000001", store: store(1), offerType: "percent", discount: { unit: "percent", value: 25 }, title: "Sample coupon: 25% off your entire order", hasCode: true, verification: "verified", lastSuccessAt: iso(2 * H), appliesTo: "storewide", expiresAt: new Date(now + 9 * D).toISOString(), pinned: true, staffPick: false },
    { offerId: "SAMPLE000002", store: store(2), offerType: "fixed", discount: { unit: "amount", amountMinor: 1_500, currency: "USD" }, title: "Sample coupon: $15 off orders of $75 or more", hasCode: true, verification: "verified", lastSuccessAt: iso(5 * H), minSpend: { amountMinor: 7_500, currency: "USD" }, appliesTo: "storewide", expiresAt: new Date(now + 4 * D).toISOString(), pinned: false, staffPick: true },
    { offerId: "SAMPLE000003", store: store(3), offerType: "free_shipping", title: "Sample coupon: free standard shipping, no minimum", hasCode: true, verification: "verified", lastSuccessAt: iso(8 * H), appliesTo: "storewide", pinned: false, staffPick: false },
    { offerId: "SAMPLE000004", store: store(4), offerType: "percent", discount: { unit: "percent", value: 15 }, title: "Sample coupon: 15% off for new customers", hasCode: true, verification: "verified", lastSuccessAt: iso(20 * H), eligibility: "New customers only", appliesTo: "storewide", expiresAt: new Date(now + 20 * D).toISOString(), pinned: false, staffPick: false },
    { offerId: "SAMPLE000005", store: store(8), offerType: "free_gift", title: "Sample deal: free gift with any skincare order", hasCode: false, verification: "verified", lastSuccessAt: iso(26 * H), appliesTo: "specific", pinned: false, staffPick: false },
    { offerId: "SAMPLE000006", store: store(6), offerType: "bogo", title: "Sample coupon: buy one, get one free on basics", hasCode: true, verification: "verified", lastSuccessAt: iso(2 * D), appliesTo: "specific", expiresAt: new Date(now + 2 * D).toISOString(), pinned: false, staffPick: false },
  ];

  const limits = DEFAULT_HOMEPAGE_SETTINGS.limits;
  const popularStores = rankStores(SAMPLE_STORES.filter((s) => s.verified > 0))
    .slice(0, limits.popularStores)
    .map((s) => storeCard(s, now));

  const categories: CategoryTabData[] = CATEGORIES.map((name, i) => ({
    id: `sample-category-${i + 1}`,
    name,
    slug: name.toLowerCase().replace(/[^a-z]+/g, "-"),
    stores: SAMPLE_STORES.filter((s) => s.category === name && s.active > 0)
      .sort((a, b) => b.active - a.active || b.verified - a.verified || a.name.localeCompare(b.name))
      .slice(0, limits.categoryStores)
      .map((s) => storeCard(s, now)),
  })).filter((c) => c.stores.length >= DEFAULT_HOMEPAGE_SETTINGS.thresholds.categoryStores);

  const reviews: ReviewCardData[] = Array.from({ length: 6 }, (_, i) => ({
    id: `sample-review-${i + 1}`,
    store: store(i + 1),
    reviewerName: `Sample Reviewer ${i + 1}`,
    rating: ([5, 4, 5, 3, 4, 5] as const)[i],
    title: ["Sample review: fast delivery", "Sample review: easy returns", "Sample review: code worked at checkout", "Sample review: decent prices", "Sample review: helpful support", "Sample review: good quality"][i],
    excerpt: "Sample review text for the development preview. A real review would describe the shopper's own experience with this store…",
    publishedAt: iso((i + 1) * 1.7 * D),
  }));

  const guides: GuideCardData[] = [
    { id: "g1", slug: "sample-guide-1", kind: "guide", title: "Sample guide: how to tell if a coupon code is current", excerpt: "Sample article summary for the development preview.", publishedAt: iso(3 * D) },
    { id: "g2", slug: "sample-guide-2", kind: "research", title: "Sample research: what share of codes still work after 30 days", excerpt: "Sample article summary for the development preview.", publishedAt: iso(9 * D) },
    { id: "g3", slug: "sample-guide-3", kind: "guide", title: "Sample guide: stacking discounts without surprises", excerpt: "Sample article summary for the development preview.", publishedAt: iso(15 * D) },
  ];

  const withCoupons = SAMPLE_STORES.filter((s) => s.active > 0);
  return {
    generatedAt: nowDate.toISOString(),
    thresholds: DEFAULT_HOMEPAGE_SETTINGS.thresholds,
    staleAfterDays: 30,
    recheckFailedVoteThreshold: 3,
    chips: rankStores(withCoupons).slice(0, limits.heroChips).map((s) => store(s.n)),
    activity,
    // Illustrative magnitudes for layout review only; production shows real counts.
    stats: [
      { key: "storesWithCodes", label: "Stores with active coupons", value: 1_284 },
      { key: "activeCoupons", label: "Active coupons", value: 9_731 },
      { key: "verifiedCoupons", label: "Coupons verified (last 30 days)", value: 2_406 },
      { key: "checks30d", label: "Verification checks (last 30 days)", value: 12_870 },
      { key: "contributions", label: "Approved shopper submissions", value: 318 },
    ],
    popularStores,
    bestCoupons,
    categories,
    hottestPicks: Array.from({ length: 8 }, (_, i) => deal(i + 1, now)),
    latestDeals: Array.from({ length: 10 }, (_, i) => deal(i + 11, now)),
    featuredMerchants: rankStores(SAMPLE_STORES.filter((s) => s.featuredOrder !== undefined && s.active > 0))
      .slice(0, limits.featuredMerchants)
      .map((s) => storeCard(s, now)),
    trendingDeals: Array.from({ length: 5 }, (_, i) => ({ ...deal(i + 31, now), clicks7d: 90 - i * 13 })),
    reviews,
    guides,
  };
}

/** The production situation today: nothing in the database. */
export function emptyFixtures(nowDate: Date): HomeData {
  const empty = homeFixtures(nowDate);
  return {
    ...empty,
    chips: [],
    activity: [],
    stats: empty.stats.map((s) => ({ ...s, value: 0 })),
    popularStores: [],
    bestCoupons: [],
    categories: [],
    hottestPicks: [],
    latestDeals: [],
    featuredMerchants: [],
    trendingDeals: [],
    reviews: [],
    guides: [],
  };
}
