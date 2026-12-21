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
import type { AccountDoc, SessionDoc, TwoFactorDoc, UserDoc, VerificationDoc } from "@/features/users/model";
import type { SavedItemDoc } from "@/features/saved/model";
import type { NotificationDoc } from "@/features/notifications/model";
import type { ReviewReportDoc } from "@/features/review-reports/model";
import type { MediaChunkDoc, MediaDoc, MediaFileDoc } from "@/features/media/model";
import type { ArticleDoc, AuthorDoc, SeoMetadataDoc } from "@/features/content/model";
import type { DailyStatisticDoc } from "@/features/analytics/model";

/**
 * Collections created in Phase 1. These are deferred to the phase whose
 * decisions define their shape:
 *  articles, authors and seo_metadata were added in Phase 8E (D-081),
 *  daily_statistics in Phase 9 (D-082).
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
  users: UserDoc;
  sessions: SessionDoc;
  accounts: AccountDoc;
  verifications: VerificationDoc;
  saved_items: SavedItemDoc;
  notifications: NotificationDoc;
  two_factors: TwoFactorDoc;
  review_reports: ReviewReportDoc;
  media: MediaDoc;
  "media_files.files": MediaFileDoc;
  "media_files.chunks": MediaChunkDoc;
  articles: ArticleDoc;
  authors: AuthorDoc;
  seo_metadata: SeoMetadataDoc;
  daily_statistics: DailyStatisticDoc;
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
  "users",
  "sessions",
  "accounts",
  "verifications",
  "saved_items",
  "notifications",
  "two_factors",
  "review_reports",
  "media",
  "media_files.files",
  "media_files.chunks",
  "articles",
  "authors",
  "seo_metadata",
  "daily_statistics",
] as const satisfies readonly CollectionName[];

export function col<N extends CollectionName>(db: Db, name: N): Collection<CollectionTypes[N]> {
  return db.collection<CollectionTypes[N]>(name);
}
