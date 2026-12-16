/**
 * Deal, holiday and special discount page shapes (Phase 6). Client-safe plain
 * JSON (cacheable, and produced by the development preview fixtures). Every
 * price, percentage and count comes from stored records; nothing is estimated.
 */
import type { CouponCardData, DealCardData, StoreCardData } from "@/features/home/types";
import type { DisplayVerificationState } from "@/features/verification/rules";
import type { ShoppingDateKind } from "@/features/holidays/calendar";
import type { Audience } from "@/features/occasions/model";
import type { DealFilters } from "./filters";

export type FacetOption = { name: string; slug: string; count: number };

export type DealsDirectoryData = {
  filters: DealFilters;
  /** Applied store and category, resolved to names (null when not filtered). */
  store: { name: string; slug: string } | null;
  category: { name: string; slug: string } | null;
  deals: DealCardData[];
  total: number;
  pageCount: number;
  /** Today's hottest deals: featured live deals with an approved image (page 1 without filters only). */
  hottest: DealCardData[];
  /** Stores and top-level categories that have live deals, with counts. */
  storeOptions: FacetOption[];
  categoryOptions: FacetOption[];
};

export type DealDetail = DealCardData & {
  publicId: string;
  description?: string;
  reasons?: string;
  /** Approved-host images only; none means the original placeholder visual. */
  images: { src: string; alt: string }[];
  startsAt?: string;
  /** Original minus sale price, only when both are stored and the sale price is lower. */
  amountOffMinor?: number;
  state: "active" | "expired";
};

export type DealCoupon = {
  offerId: string;
  title: string;
  hasCode: boolean;
  verification: DisplayVerificationState;
  lastSuccessAt?: string;
};

export type DealPageData = {
  deal: DealDetail;
  store: { name: string; slug: string; domain?: string; logoUrl?: string; publicId: string };
  /** The live coupon attached to the deal, if any (Show Code goes through the store page reveal). */
  coupon: DealCoupon | null;
  categories: { name: string; slug: string; parent?: { name: string; slug: string } }[];
  occasions: { name: string; slug: string }[];
  relatedDeals: DealCardData[];
  relatedStores: StoreCardData[];
};

export type HolidaySummary = {
  slug: string;
  name: string;
  officialName?: string;
  kind: ShoppingDateKind;
  /** Next date (today or later, US Eastern), absent for seasons. */
  date?: string;
  observed?: string;
  timing?: string;
  /** Live coupons and deals staff linked to this occasion. */
  offerCount: number;
};

export type HolidayDirectoryData = { dated: HolidaySummary[]; seasons: HolidaySummary[] };

export type HolidayPageData = {
  holiday: HolidaySummary;
  /** This year's and next year's dates (calculated), for the "When is …" answer. */
  dates: { year: number; date?: string; observed?: string }[];
  coupons: CouponCardData[];
  deals: DealCardData[];
  /** Other upcoming occasions, for navigation. */
  upcoming: HolidaySummary[];
};

export type AudiencePageData = {
  audience: Audience;
  coupons: CouponCardData[];
  deals: DealCardData[];
};
