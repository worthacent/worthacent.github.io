/**
 * Store page data shapes (client-safe: plain JSON, ids as strings, times as
 * ISO strings). Produced by queries.ts (production) or by the labelled
 * fixtures of the development preview. Coupon CODES are never part of
 * StorePageData; only RevealOffer carries one, for one validated offer.
 */
import type { DisplayVerificationState } from "@/features/verification/rules";
import type { Discount, MoneyValue, OfferType } from "@/features/home/types";

export type VerificationSource = "admin" | "merchant" | "community_checkout";

export type VerificationEvent = { at: string; source: VerificationSource; result: "success" | "failure" };

export type StoreOfferData = {
  offerId: string;
  hasCode: boolean;
  offerType: OfferType;
  discount?: Discount;
  title: string;
  description?: string;
  minSpend?: MoneyValue;
  restrictions?: string;
  eligibility?: string;
  products?: string;
  appliesTo: "storewide" | "specific" | "unknown";
  stacking: "allowed" | "not_allowed" | "unknown";
  startsAt?: string;
  expiresAt?: string;
  featured: boolean;
  staffPick: boolean;
  verification: {
    status: "unverified" | "verified" | "failed";
    successCount: number;
    failureCount: number;
    lastSuccessAt?: string;
    lastFailureAt?: string;
  };
  /** Eligible shopper feedback ("Did this code work?"). Never a verification. */
  votes: { worked: number; failed: number };
  /** The offer's latest trusted verification records, newest first (at most 5). */
  history: VerificationEvent[];
  createdAt: string;
};

export type StoreDealData = {
  dealId: string;
  title: string;
  productName: string;
  description?: string;
  price?: { originalMinor?: number; saleMinor?: number; currency: "USD" };
  discountPercent?: number;
  expiresAt?: string;
  createdAt: string;
};

export type StoreRef = { name: string; slug: string; domain?: string; logoUrl?: string };

export type StorePageData = {
  store: StoreRef & {
    publicId: string;
    description?: string;
    /** Only policies an editor checked (policies.verifiedAt set). */
    policies?: { shipping?: string; returns?: string; payment?: string; verifiedAt: string };
    /** Only with real, moderated reviews (stats.ratingCount > 0). */
    rating?: { average: number; count: number };
    updatedAt: string;
  };
  /** Published categories of the store, primary first, each with its published parent. */
  categories: { name: string; slug: string; parent?: { name: string; slug: string } }[];
  /** Active when loaded; the view filters again at request time. */
  offers: StoreOfferData[];
  /** Published offers that expired recently (separate, labelled section). */
  expired: StoreOfferData[];
  deals: StoreDealData[];
  /** Latest trusted verification records of the store's offers, newest first. */
  activity: (VerificationEvent & { offerId: string; offerTitle: string })[];
  related: (StoreRef & { activeOffers: number })[];
  rules: { staleAfterDays: number; recheckFailedVoteThreshold: number; minRecordsForSuccessRate: number };
};

/** Links for one offer. Production: /store/… and /out/…; the preview passes its own. */
export type OfferLinks = { revealHref: string; outHref: string };

export type OfferView = StoreOfferData & OfferLinks & {
  state: DisplayVerificationState;
  headline: string;
  /** Filter group (§10 sidebar: coupon type and discount type). */
  discountKind: "percent" | "amount" | "free_shipping" | "other";
  successRate?: { percent: number; successes: number; sample: number };
};

export type DealView = StoreDealData & { outHref: string; headline: string };

export type ActivityView = { key: string; at: string; offerTitle: string; revealHref?: string; text: string; positive: boolean };

export type StorePageView = {
  store: StorePageData["store"];
  visitHref: string;
  categories: StorePageData["categories"];
  h1: string;
  /** Direct answer (§10): built only from the records on this page. */
  answer: string;
  best?: OfferView;
  verified: OfferView[];
  other: OfferView[];
  /** Code-less offers ("Get Deal") followed by deal records. */
  codelessOffers: OfferView[];
  deals: DealView[];
  expired: OfferView[];
  stats: {
    active: number;
    codes: number;
    deals: number;
    verified: number;
    bestPercent?: number;
    bestAmount?: { amountMinor: number; currency: "USD" };
    lastUpdated?: string;
  };
  topOffers: { offerId: string; label: string }[];
  activity: ActivityView[];
  related: StorePageData["related"];
  faqs: { question: string; answer: string }[];
  rules: StorePageData["rules"];
};

/** The one offer a reveal shows, WITH its code when it has one. */
export type RevealOffer = {
  offerId: string;
  title: string;
  headline: string;
  code?: string;
  description?: string;
  minSpend?: MoneyValue;
  restrictions?: string;
  eligibility?: string;
  products?: string;
  appliesTo: "storewide" | "specific" | "unknown";
  stacking: "allowed" | "not_allowed" | "unknown";
  expiresAt?: string;
  state: DisplayVerificationState;
  shopHref: string;
};
