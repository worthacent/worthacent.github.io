import "server-only";
import type { Collection, Db } from "mongodb";
import type { StoreDoc } from "@/features/stores/model";
import type { CategoryDoc } from "@/features/categories/model";
import type { CouponDoc } from "@/features/coupons/model";
import type { DealDoc } from "@/features/deals/model";
import type { ReviewDoc } from "@/features/reviews/model";
import type { CouponVerificationDoc, CouponVoteDoc } from "@/features/verification/model";
import type { ClickEventDoc } from "@/features/clicks/model";
import type { AffiliateLinkDoc } from "@/features/affiliates/model";
import type { SubmissionDoc } from "@/features/submissions/model";
import type { AuditLogDoc, RateLimitDoc, RedirectDoc, SettingsDoc } from "@/features/admin/model";

/**
 * Collections created in Phase 1. These are deferred to the phase whose
 * decisions define their shape:
 *  users + auth collections (Phase 7, O-4), saved_items and notifications (Phase 7),
 *  media (O-7), articles and authors (content phase), seo_metadata (Phase 10),
 *  daily_statistics (Phase 9).
 */
export type CollectionTypes = {
  stores: StoreDoc;
  categories: CategoryDoc;
  coupons: CouponDoc;
  deals: DealDoc;
  reviews: ReviewDoc;
  coupon_verifications: CouponVerificationDoc;
  coupon_votes: CouponVoteDoc;
  click_events: ClickEventDoc;
  affiliate_links: AffiliateLinkDoc;
  submissions: SubmissionDoc;
  settings: SettingsDoc;
  rate_limits: RateLimitDoc;
  audit_logs: AuditLogDoc;
  redirects: RedirectDoc;
};

export type CollectionName = keyof CollectionTypes;

export const COLLECTION_NAMES = [
  "stores",
  "categories",
  "coupons",
  "deals",
  "reviews",
  "coupon_verifications",
  "coupon_votes",
  "click_events",
  "affiliate_links",
  "submissions",
  "settings",
  "rate_limits",
  "audit_logs",
  "redirects",
] as const satisfies readonly CollectionName[];

export function col<N extends CollectionName>(db: Db, name: N): Collection<CollectionTypes[N]> {
  return db.collection<CollectionTypes[N]>(name);
}
