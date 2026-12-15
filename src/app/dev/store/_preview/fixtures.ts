import type { RevealOffer, StoreOfferData, StorePageData } from "@/features/store-page/types";

/**
 * SYNTHETIC FIXTURES FOR THE DEVELOPMENT STORE PAGE PREVIEW ONLY (Phase 4).
 * - One FICTIONAL merchant, "A-Sample Store" on the reserved `.example`
 *   domain: no genuine merchant is ever paired with a sample code, discount,
 *   verification or feedback (owner rule).
 * - Every code starts with "SAMPLE" and every title says "Sample".
 * - Never written to MongoDB, never imported by production code (this folder
 *   is compiled only under `next dev`, see next.config.ts).
 * Times are relative to `now`, so the preview always looks current.
 */

const H = 3_600_000;
const D = 24 * H;

export const SAMPLE_STORE_NAME = "A-Sample Store";
const iso = (now: Date, deltaMs: number) => new Date(now.getTime() + deltaMs).toISOString();

type Sample = Omit<StoreOfferData, "votes" | "history" | "createdAt"> & {
  code?: string;
  createdHoursAgo: number;
  votes?: StoreOfferData["votes"];
  checks?: { hoursAgo: number; source: "admin" | "merchant" | "community_checkout"; result: "success" | "failure" }[];
};

function samples(now: Date): Sample[] {
  const verified = (successCount: number, failureCount: number, lastSuccessHoursAgo: number) => ({
    status: "verified" as const,
    successCount,
    failureCount,
    lastSuccessAt: iso(now, -lastSuccessHoursAgo * H),
  });
  return [
    {
      offerId: "SmplOffer001",
      code: "SAMPLE20",
      hasCode: true,
      offerType: "percent",
      discount: { unit: "percent", value: 20 },
      title: "Sample: 20% off sitewide",
      description: "Sample description. Fictional offer for the development preview.",
      appliesTo: "storewide",
      stacking: "not_allowed",
      expiresAt: iso(now, 12 * D),
      featured: true,
      staffPick: false,
      verification: verified(5, 1, 6),
      createdHoursAgo: 72,
      votes: { worked: 3, failed: 1 },
      checks: [
        { hoursAgo: 6, source: "admin", result: "success" },
        { hoursAgo: 50, source: "community_checkout", result: "success" },
        { hoursAgo: 120, source: "merchant", result: "success" },
      ],
    },
    {
      offerId: "SmplOffer002",
      code: "SAMPLE15OFF75",
      hasCode: true,
      offerType: "fixed",
      discount: { unit: "amount", amountMinor: 1500, currency: "USD" },
      title: "Sample: $15 off orders of $75 or more",
      minSpend: { amountMinor: 7500, currency: "USD" },
      restrictions: "Sample restriction: excludes gift cards.",
      appliesTo: "storewide",
      stacking: "unknown",
      featured: false,
      staffPick: true,
      verification: verified(2, 0, 30),
      createdHoursAgo: 40,
      checks: [{ hoursAgo: 30, source: "admin", result: "success" }],
    },
    {
      offerId: "SmplOffer003",
      code: "SAMPLESHIP",
      hasCode: true,
      offerType: "free_shipping",
      title: "Sample: free shipping on any order",
      eligibility: "Sample eligibility: new customers only.",
      appliesTo: "unknown",
      stacking: "allowed",
      featured: false,
      staffPick: false,
      verification: verified(1, 0, 90),
      createdHoursAgo: 100,
      checks: [{ hoursAgo: 90, source: "merchant", result: "success" }],
    },
    {
      offerId: "SmplOffer004",
      code: "SAMPLE10",
      hasCode: true,
      offerType: "percent",
      discount: { unit: "percent", value: 10 },
      title: "Sample: 10% off selected items (verification out of date)",
      products: "Sample product range only.",
      appliesTo: "specific",
      stacking: "unknown",
      featured: false,
      staffPick: false,
      verification: verified(1, 0, 45 * 24),
      createdHoursAgo: 60 * 24,
      checks: [{ hoursAgo: 45 * 24, source: "admin", result: "success" }],
    },
    {
      offerId: "SmplOffer005",
      code: "SAMPLENEW",
      hasCode: true,
      offerType: "percent",
      discount: { unit: "percent", value: 25 },
      title: "Sample: 25% off one item (not verified yet)",
      appliesTo: "unknown",
      stacking: "unknown",
      expiresAt: iso(now, 2 * D),
      featured: false,
      staffPick: false,
      verification: { status: "unverified", successCount: 0, failureCount: 0 },
      createdHoursAgo: 3,
    },
    {
      offerId: "SmplOffer006",
      code: "SAMPLEFAIL",
      hasCode: true,
      offerType: "fixed",
      discount: { unit: "amount", amountMinor: 1000, currency: "USD" },
      title: "Sample: $10 off (failed its last check)",
      appliesTo: "unknown",
      stacking: "unknown",
      featured: false,
      staffPick: false,
      verification: { status: "failed", successCount: 1, failureCount: 1, lastSuccessAt: iso(now, -20 * D), lastFailureAt: iso(now, -2 * D) },
      createdHoursAgo: 30 * 24,
      votes: { worked: 0, failed: 2 },
      checks: [
        { hoursAgo: 48, source: "admin", result: "failure" },
        { hoursAgo: 20 * 24, source: "admin", result: "success" },
      ],
    },
    {
      offerId: "SmplOffer007",
      hasCode: false,
      offerType: "sale",
      title: "Sample: seasonal sale, up to 40% off marked prices",
      appliesTo: "specific",
      stacking: "unknown",
      expiresAt: iso(now, 5 * D),
      featured: false,
      staffPick: false,
      verification: { status: "unverified", successCount: 0, failureCount: 0 },
      createdHoursAgo: 20,
    },
    {
      offerId: "SmplOffer008",
      hasCode: false,
      offerType: "bogo",
      title: "Sample: buy one, get one free on sample socks",
      appliesTo: "specific",
      stacking: "unknown",
      featured: false,
      staffPick: false,
      verification: verified(1, 0, 10),
      createdHoursAgo: 15,
      checks: [{ hoursAgo: 10, source: "admin", result: "success" }],
    },
  ];
}

function toData(s: Sample, now: Date): StoreOfferData {
  const offer: Partial<Sample> = { ...s };
  delete offer.code;
  delete offer.createdHoursAgo;
  delete offer.checks;
  return {
    ...(offer as Omit<StoreOfferData, "votes" | "history" | "createdAt">),
    votes: s.votes ?? { worked: 0, failed: 0 },
    history: (s.checks ?? []).map((c) => ({ at: iso(now, -c.hoursAgo * H), source: c.source, result: c.result })),
    createdAt: iso(now, -s.createdHoursAgo * H),
  };
}

export function sampleStoreData(now: Date, empty = false): StorePageData {
  const list = empty ? [] : samples(now);
  const offers = list.map((s) => toData(s, now));
  return {
    store: {
      publicId: "SmplStore001",
      name: SAMPLE_STORE_NAME,
      slug: "a-sample-store",
      domain: "a-sample-store.example",
      description:
        "A-Sample Store is a fictional merchant used only in this development preview. Its offers, codes, checks and feedback are sample data and are never stored in the database.",
      updatedAt: iso(now, -2 * D),
    },
    categories: [{ name: "Sample Subcategory", slug: "sample-subcategory", parent: { name: "Sample Category", slug: "sample-category" } }],
    offers,
    expired: empty
      ? []
      : [
          toData(
            {
              offerId: "SmplOffer090",
              hasCode: true,
              offerType: "percent",
              discount: { unit: "percent", value: 30 },
              title: "Sample: 30% off (ended)",
              appliesTo: "storewide",
              stacking: "unknown",
              expiresAt: iso(now, -3 * D),
              featured: false,
              staffPick: false,
              verification: { status: "unverified", successCount: 0, failureCount: 0 },
              createdHoursAgo: 20 * 24,
            },
            now,
          ),
        ],
    deals: empty
      ? []
      : [
          {
            dealId: "SmplDeal0001",
            title: "Sample: sample jacket price drop",
            productName: "Sample jacket",
            price: { originalMinor: 12000, saleMinor: 8400, currency: "USD" },
            discountPercent: 30,
            expiresAt: iso(now, 4 * D),
            createdAt: iso(now, -26 * H),
          },
        ],
    activity: empty
      ? []
      : list
          .flatMap((s) => (s.checks ?? []).map((c) => ({ at: iso(now, -c.hoursAgo * H), source: c.source, result: c.result, offerId: s.offerId, offerTitle: s.title })))
          .sort((a, b) => b.at.localeCompare(a.at))
          .slice(0, 10),
    related: [
      { name: "B-Sample Store", slug: "b-sample-store", domain: "b-sample-store.example", activeOffers: 4 },
      { name: "C-Sample Outlet", slug: "c-sample-outlet", domain: "c-sample-outlet.example", activeOffers: 0 },
    ],
    rules: { staleAfterDays: 30, recheckFailedVoteThreshold: 3, minRecordsForSuccessRate: 5 },
  };
}

/** The sample reveal for one offer id (with its SAMPLE code), or null. */
export function sampleReveal(now: Date, offerId: string | undefined): (Omit<RevealOffer, "headline" | "state" | "shopHref"> & { sample: Sample }) | null {
  const s = samples(now).find((x) => x.offerId === offerId);
  if (!s) return null;
  return {
    sample: s,
    offerId: s.offerId,
    title: s.title,
    ...(s.code ? { code: s.code } : {}),
    ...(s.description ? { description: s.description } : {}),
    ...(s.minSpend ? { minSpend: s.minSpend } : {}),
    ...(s.restrictions ? { restrictions: s.restrictions } : {}),
    ...(s.eligibility ? { eligibility: s.eligibility } : {}),
    ...(s.products ? { products: s.products } : {}),
    appliesTo: s.appliesTo,
    stacking: s.stacking,
    ...(s.expiresAt ? { expiresAt: s.expiresAt } : {}),
  };
}
