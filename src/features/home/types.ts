/**
 * Homepage data shapes (client-safe: no driver, no server-only imports).
 * Everything is plain JSON (ids as strings, times as ISO strings) so it can be
 * cached by `'use cache'`, passed to client components, and produced either by
 * the database queries (production) or by the labelled fixtures of the
 * development preview (D-046). Coupon CODES are never part of these shapes.
 */
import type { DisplayVerificationState } from "@/features/verification/rules";

export type CurrencyCode = "USD";
export type OfferType = "percent" | "fixed" | "free_shipping" | "bogo" | "free_gift" | "starting_price" | "sale" | "other";
export type Discount = { unit: "percent"; value: number } | { unit: "amount"; amountMinor: number; currency: CurrencyCode };
export type MoneyValue = { amountMinor: number; currency: CurrencyCode };

export type StoreSummary = {
  id: string;
  name: string;
  slug: string;
  domain?: string;
  /**
   * Production: only an https URL on an approved host (config/images.ts).
   * The development reference preview also passes locally bundled logo files.
   */
  logoUrl?: string;
};

export type StoreCardData = StoreSummary & {
  activeCoupons: number;
  verifiedCoupons: number;
  /** Label of the store's top-ranked VERIFIED offer, e.g. "20% off". Never computed across units. */
  bestOfferLabel?: string;
  /** Most recent successful verification of an active coupon. */
  lastVerifiedAt?: string;
  featured: boolean;
  /**
   * Factual merchant profile shown INSTEAD of the offer figures above. Only the
   * development reference preview (real merchants, no offers) sets it; the
   * production queries never do, so production cards are unchanged.
   */
  profile?: { description: string };
};

export type CouponCardData = {
  offerId: string;
  store: StoreSummary;
  offerType: OfferType;
  discount?: Discount;
  title: string;
  /** Whether a code exists. The code itself is never sent to the page. */
  hasCode: boolean;
  verification: DisplayVerificationState;
  lastSuccessAt?: string;
  minSpend?: MoneyValue;
  appliesTo: "storewide" | "specific" | "unknown";
  eligibility?: string;
  expiresAt?: string;
  pinned: boolean;
  staffPick: boolean;
};

/**
 * Activity kinds (P3-4). Three families that are always worded and styled
 * differently: confirmed verification, shopper feedback, and new or approved offers.
 */
export type ActivityKind =
  | "team_check_worked"
  | "team_check_failed"
  | "merchant_confirmed"
  | "merchant_reported_failed"
  | "shopper_report_worked"
  | "shopper_report_failed"
  | "offer_added"
  | "submission_approved"
  | "feedback_worked"
  | "feedback_failed";

export type ActivityEvent = {
  id: string;
  kind: ActivityKind;
  at: string;
  store: StoreSummary;
  offerTitle: string;
  hasCode: boolean;
};

export type StatKey = "storesWithCodes" | "activeCoupons" | "verifiedCoupons" | "checks30d" | "contributions";
export type StatTile = { key: StatKey; label: string; value: number };

export type CategoryTabData = { id: string; name: string; slug: string; icon?: string; stores: StoreCardData[] };

export type DealImage =
  | { kind: "url"; src: string; alt: string }
  /** Original generated visual (dev preview, or a deal without an approved image). Decorative. */
  | { kind: "placeholder"; seed: number; icon?: string };

export type DealCardData = {
  id: string;
  slug: string;
  title: string;
  productName: string;
  store: StoreSummary;
  image: DealImage;
  currency: CurrencyCode;
  saleMinor?: number;
  originalMinor?: number;
  /** Present only when computed from both prices (computeDiscountPercent). */
  discountPercent?: number;
  /** Staff-assigned labels only (Q-1). */
  labels: string[];
  publishedAt: string;
  expiresAt?: string;
  /** Deal-out clicks in the last 7 days (trending block only). Clicks, not uses. */
  clicks7d?: number;
};

export type ReviewCardData = {
  id: string;
  store: StoreSummary;
  reviewerName: string;
  rating: 1 | 2 | 3 | 4 | 5;
  title: string;
  excerpt: string;
  publishedAt: string;
};

export type GuideCardData = {
  id: string;
  slug: string;
  kind: "guide" | "research";
  title: string;
  excerpt: string;
  publishedAt: string;
};

export type HomeThresholds = {
  activityEvents: number;
  popularStores: number;
  bestCoupons: number;
  categoryStores: number;
  categories: number;
  hottestPicks: number;
  latestDeals: number;
  guides: number;
  reviews: number;
};

/** Everything the homepage can show. Arrays may be empty; visibility is decided by selectHomeView(). */
/** The promotional banner as configured and resolved (Phase 8D). Dates are checked per request. */
export type HomeBannerData = { src: string; alt: string; width: number; height: number; href?: string; startsAt?: string; endsAt?: string };

export type HomeData = {
  generatedAt: string;
  /** Sections the admin hid (Phase 8D); absent = none. */
  hiddenSections?: readonly string[];
  /** Absent or null = no banner. */
  banner?: HomeBannerData | null;
  thresholds: HomeThresholds;
  staleAfterDays: number;
  /** Current recheck threshold (verification rules), for the How We Verify text. */
  recheckFailedVoteThreshold: number;
  chips: StoreSummary[];
  activity: ActivityEvent[];
  stats: StatTile[];
  popularStores: StoreCardData[];
  bestCoupons: CouponCardData[];
  categories: CategoryTabData[];
  hottestPicks: DealCardData[];
  latestDeals: DealCardData[];
  featuredMerchants: StoreCardData[];
  trendingDeals: DealCardData[];
  reviews: ReviewCardData[];
  guides: GuideCardData[];
};

/** What is actually rendered. `null` = section hidden (no empty sections, D-044). */
export type HomeView = {
  chips: StoreSummary[] | null;
  activity: ActivityEvent[] | null;
  stats: { tiles: StatTile[]; asOf: string } | null;
  popularStores: StoreCardData[] | null;
  bestCoupons: CouponCardData[] | null;
  categories: CategoryTabData[] | null;
  hottestPicks: DealCardData[] | null;
  latestDeals: {
    feed: DealCardData[];
    featuredMerchants: StoreCardData[] | null;
    trendingDeals: DealCardData[] | null;
    guides: GuideCardData[] | null;
  } | null;
  reviews: ReviewCardData[] | null;
  /** Current rules for the How We Verify text, or null when the section is hidden. */
  howWeVerify: { staleAfterDays: number; recheckFailedVoteThreshold: number } | null;
  guides: GuideCardData[] | null;
  azDirectory: boolean;
  /** Promotional banner, only while active, in its dates and its image published. */
  banner?: { src: string; alt: string; width: number; height: number; href?: string } | null;
};
