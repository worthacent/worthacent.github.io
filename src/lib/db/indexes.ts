import "server-only";
import type { IndexDescription } from "mongodb";
import type { CollectionName } from "@/lib/db/collections";
import { NOTIFICATION_RETENTION_DAYS } from "@/features/notifications/model";

/**
 * Index definitions (docs/DATABASE_SCHEMA.md). Every index has an explicit
 * name, so verification compares by name and key and detects drift.
 *
 * Indexes are added only for planned query paths. Each one costs write
 * throughput and Atlas storage.
 */
export function indexDefinitions(options: { clickRetentionDays: number }): Record<CollectionName, IndexDescription[]> {
  return {
    stores: [
      { key: { slug: 1 }, name: "slug_unique", unique: true },
      { key: { publicId: 1 }, name: "publicId_unique", unique: true },
      // Unique only when present: stores without a known domain are allowed.
      { key: { domain: 1 }, name: "domain_unique", unique: true, partialFilterExpression: { domain: { $type: "string" } } },
      { key: { status: 1, directoryBucket: 1, name: 1 }, name: "directory_az" },
      { key: { status: 1, categoryIds: 1, "stats.activeCoupons": -1 }, name: "category_listing" },
      { key: { status: 1, featuredOnHome: 1, featuredOrder: 1 }, name: "home_featured" },
      // Homepage "Popular verified stores" candidates (Phase 3, D-052).
      { key: { status: 1, "stats.verifiedCoupons": -1, "stats.lastVerifiedAt": -1 }, name: "verified_ranking" },
      { key: { searchKeys: 1 }, name: "search_prefix" },
      {
        key: { name: "text", aliases: "text", description: "text" },
        name: "search_text",
        weights: { name: 10, aliases: 8, description: 1 },
        default_language: "english",
      },
    ],
    categories: [
      // parentId is absent for top-level categories, and the absent value is
      // indexed as null. So top-level slugs are unique among themselves, and
      // subcategory slugs are unique within their parent.
      { key: { parentId: 1, slug: 1 }, name: "parent_slug_unique", unique: true },
      { key: { status: 1, parentId: 1, order: 1 }, name: "tree_listing" },
    ],
    coupons: [
      { key: { offerId: 1 }, name: "offerId_unique", unique: true },
      { key: { storeId: 1, status: 1, expiresAt: 1 }, name: "store_active" },
      { key: { status: 1, featured: 1, "verification.status": 1, expiresAt: 1 }, name: "home_featured" },
      // Homepage "Today's best coupons" candidates, hinted by queries.ts (owner review §9, D-053):
      // equality on status and verification status, then the sort (featured, last success),
      // which also serves the freshness range. Measured: 7,406 documents examined and an
      // in-memory sort with the older home_featured index.
      { key: { status: 1, "verification.status": 1, featured: -1, "verification.lastSuccessAt": -1 }, name: "best_candidates" },
      { key: { storeId: 1, codeNormalized: 1 }, name: "duplicate_code", partialFilterExpression: { codeNormalized: { $type: "string" } } },
      { key: { status: 1, expiresAt: 1 }, name: "expiry_sweep" },
      // Homepage activity: newly published coupons (Phase 3, D-052).
      { key: { status: 1, createdAt: -1 }, name: "latest_published" },
      // Holiday and special discount pages (Phase 6, D-068).
      { key: { status: 1, occasions: 1, expiresAt: 1 }, name: "occasion_active" },
      { key: { status: 1, audiences: 1, expiresAt: 1 }, name: "audience_active" },
    ],
    deals: [
      { key: { slug: 1 }, name: "slug_unique", unique: true },
      { key: { publicId: 1 }, name: "publicId_unique", unique: true },
      { key: { status: 1, createdAt: -1 }, name: "latest" },
      { key: { status: 1, storeId: 1, createdAt: -1 }, name: "store_latest" },
      { key: { status: 1, categoryIds: 1, createdAt: -1 }, name: "category_latest" },
      { key: { status: 1, featured: 1, createdAt: -1 }, name: "featured_latest" },
      // Holiday and special discount pages (Phase 6, D-068).
      { key: { status: 1, occasions: 1, createdAt: -1 }, name: "occasion_latest" },
      { key: { status: 1, audiences: 1, createdAt: -1 }, name: "audience_latest" },
      { key: { status: 1, expiresAt: 1 }, name: "expiry_sweep" },
    ],
    reviews: [
      { key: { storeId: 1, status: 1, createdAt: -1 }, name: "store_reviews" },
      { key: { userId: 1, createdAt: -1 }, name: "user_reviews" },
      // Superseded by store_user_unique (one review per user per store, D-071). Kept
      // because db:init never drops an index; removal needs owner approval.
      { key: { storeId: 1, userId: 1 }, name: "store_user" },
      { key: { storeId: 1, userId: 1 }, name: "store_user_unique", unique: true },
      // Moderation queue: oldest pending first.
      { key: { status: 1, createdAt: 1 }, name: "moderation_queue" },
      // Homepage community reviews: newest approved first (Phase 3, D-052).
      { key: { status: 1, createdAt: -1 }, name: "latest_approved" },
    ],
    coupon_verifications: [
      { key: { couponId: 1, verifiedAt: -1 }, name: "coupon_history" },
      { key: { storeId: 1, verifiedAt: -1 }, name: "store_history" },
      { key: { verifiedAt: -1 }, name: "live_feed" },
    ],
    coupon_votes: [
      // Duplicate-vote prevention: one vote per voter per coupon.
      { key: { couponId: 1, voterKey: 1 }, name: "coupon_voter_unique", unique: true },
      { key: { couponId: 1, vote: 1, flagged: 1, updatedAt: -1 }, name: "coupon_tally" },
      // Homepage activity: recent community feedback, labelled as feedback, never as verification (Phase 3, D-052).
      { key: { flagged: 1, updatedAt: -1 }, name: "recent_feedback" },
    ],
    click_events: [
      { key: { createdAt: 1 }, name: "retention_ttl", expireAfterSeconds: options.clickRetentionDays * 86_400 },
      { key: { storeId: 1, createdAt: -1 }, name: "store_clicks" },
      { key: { couponId: 1, createdAt: -1 }, name: "coupon_clicks", partialFilterExpression: { couponId: { $type: "objectId" } } },
      { key: { dealId: 1, createdAt: -1 }, name: "deal_clicks", partialFilterExpression: { dealId: { $type: "objectId" } } },
      // Phase 8C (D-079): real click counts per affiliate link on /admin/affiliate-links/.
      { key: { affiliateLinkId: 1, createdAt: -1 }, name: "affiliate_clicks", partialFilterExpression: { affiliateLinkId: { $type: "objectId" } } },
    ],
    affiliate_links: [
      { key: { storeId: 1, active: 1 }, name: "store_links" },
      { key: { couponId: 1 }, name: "coupon_links", partialFilterExpression: { couponId: { $type: "objectId" } } },
      { key: { dealId: 1 }, name: "deal_links", partialFilterExpression: { dealId: { $type: "objectId" } } },
    ],
    submissions: [
      { key: { status: 1, type: 1, createdAt: 1 }, name: "moderation_queue" },
      { key: { submitterId: 1, createdAt: -1 }, name: "submitter_history" },
      // Duplicate prevention (D-071): one PENDING submission per offer key.
      { key: { dedupeKey: 1 }, name: "pending_dedupe_unique", unique: true, partialFilterExpression: { status: "pending" } },
    ],
    settings: [],
    rate_limits: [{ key: { expiresAt: 1 }, name: "window_ttl", expireAfterSeconds: 0 }],
    audit_logs: [
      { key: { entity: 1, entityId: 1, createdAt: -1 }, name: "entity_history" },
      { key: { actorId: 1, createdAt: -1 }, name: "actor_history" },
      // Phase 8 (D-074): the dashboard's recent staff activity, newest first.
      { key: { createdAt: -1 }, name: "recent_activity" },
    ],
    redirects: [{ key: { fromPath: 1 }, name: "fromPath_unique", unique: true }],
    // ── Phase 7 (D-071) ──
    users: [{ key: { email: 1 }, name: "email_unique", unique: true }],
    sessions: [
      { key: { token: 1 }, name: "token_unique", unique: true },
      { key: { userId: 1 }, name: "user_sessions" },
      // Expired sessions are deleted automatically.
      { key: { expiresAt: 1 }, name: "expiry_ttl", expireAfterSeconds: 0 },
    ],
    accounts: [
      { key: { userId: 1 }, name: "user_accounts" },
      { key: { providerId: 1, accountId: 1 }, name: "provider_account_unique", unique: true },
    ],
    verifications: [
      { key: { identifier: 1 }, name: "identifier_lookup" },
      // Expired reset tokens are deleted automatically.
      { key: { expiresAt: 1 }, name: "expiry_ttl", expireAfterSeconds: 0 },
    ],
    // ── Phase 8 (D-074) ──
    two_factors: [{ key: { userId: 1 }, name: "user_unique", unique: true }],
    // ── Phase 8C (D-079) ──
    review_reports: [
      // One report per member per review.
      { key: { reviewId: 1, reporterId: 1 }, name: "review_reporter_unique", unique: true },
      { key: { status: 1, createdAt: -1 }, name: "open_reports" },
    ],
    // ── Phase 8D (D-080) ──
    media: [
      { key: { publicId: 1 }, name: "public_id_unique", unique: true },
      { key: { contentHash: 1 }, name: "content_hash" },
      { key: { status: 1, createdAt: -1 }, name: "status_recent" },
      { key: { kind: 1, status: 1, createdAt: -1 }, name: "kind_status_recent" },
    ],
    // Phase 8E (D-081).
    articles: [
      { key: { slug: 1 }, name: "slug_unique", unique: true },
      { key: { status: 1, publishedAt: -1 }, name: "published_recent" },
      { key: { kind: 1, status: 1, publishedAt: -1 }, name: "kind_published_recent" },
      { key: { authorIds: 1, status: 1, publishedAt: -1 }, name: "author_published_recent" },
      { key: { featuredMediaId: 1 }, name: "featured_media", partialFilterExpression: { featuredMediaId: { $exists: true } } },
    ],
    authors: [
      { key: { slug: 1 }, name: "slug_unique", unique: true },
      { key: { status: 1, name: 1 }, name: "status_name" },
    ],
    seo_metadata: [],
    // Phase 9 (D-082): one row per day, metric and store (site-wide rows have no storeId).
    daily_statistics: [
      { key: { metric: 1, day: 1, storeId: 1 }, name: "day_metric_store_unique", unique: true },
      { key: { storeId: 1, metric: 1, day: -1 }, name: "store_history", partialFilterExpression: { storeId: { $type: "objectId" } } },
    ],
    // GridFS indexes, with the names and keys the MongoDB driver itself uses, so it never adds its own.
    "media_files.files": [{ key: { filename: 1, uploadDate: 1 }, name: "filename_1_uploadDate_1" }],
    "media_files.chunks": [{ key: { files_id: 1, n: 1 }, name: "files_id_1_n_1", unique: true }],
    saved_items: [
      { key: { userId: 1, kind: 1, targetId: 1 }, name: "user_item_unique", unique: true },
      { key: { userId: 1, createdAt: -1 }, name: "user_saved" },
    ],
    notifications: [
      { key: { userId: 1, createdAt: -1 }, name: "user_notifications" },
      { key: { createdAt: 1 }, name: "retention_ttl", expireAfterSeconds: NOTIFICATION_RETENTION_DAYS * 86_400 },
    ],
  };
}
