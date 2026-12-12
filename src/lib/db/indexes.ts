import "server-only";
import type { IndexDescription } from "mongodb";
import type { CollectionName } from "@/lib/db/collections";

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
      { key: { storeId: 1, codeNormalized: 1 }, name: "duplicate_code", partialFilterExpression: { codeNormalized: { $type: "string" } } },
      { key: { status: 1, expiresAt: 1 }, name: "expiry_sweep" },
    ],
    deals: [
      { key: { slug: 1 }, name: "slug_unique", unique: true },
      { key: { publicId: 1 }, name: "publicId_unique", unique: true },
      { key: { status: 1, createdAt: -1 }, name: "latest" },
      { key: { status: 1, storeId: 1, createdAt: -1 }, name: "store_latest" },
      { key: { status: 1, categoryIds: 1, createdAt: -1 }, name: "category_latest" },
      { key: { status: 1, featured: 1, createdAt: -1 }, name: "featured_latest" },
      { key: { status: 1, expiresAt: 1 }, name: "expiry_sweep" },
    ],
    reviews: [
      { key: { storeId: 1, status: 1, createdAt: -1 }, name: "store_reviews" },
      { key: { userId: 1, createdAt: -1 }, name: "user_reviews" },
      // NOT unique yet: whether a user may write one review per store or more
      // is a moderation-rule decision (O-13).
      { key: { storeId: 1, userId: 1 }, name: "store_user" },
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
    ],
    click_events: [
      { key: { createdAt: 1 }, name: "retention_ttl", expireAfterSeconds: options.clickRetentionDays * 86_400 },
      { key: { storeId: 1, createdAt: -1 }, name: "store_clicks" },
      { key: { couponId: 1, createdAt: -1 }, name: "coupon_clicks", partialFilterExpression: { couponId: { $type: "objectId" } } },
      { key: { dealId: 1, createdAt: -1 }, name: "deal_clicks", partialFilterExpression: { dealId: { $type: "objectId" } } },
    ],
    affiliate_links: [
      { key: { storeId: 1, active: 1 }, name: "store_links" },
      { key: { couponId: 1 }, name: "coupon_links", partialFilterExpression: { couponId: { $type: "objectId" } } },
      { key: { dealId: 1 }, name: "deal_links", partialFilterExpression: { dealId: { $type: "objectId" } } },
    ],
    submissions: [
      { key: { status: 1, type: 1, createdAt: 1 }, name: "moderation_queue" },
      { key: { submitterId: 1, createdAt: -1 }, name: "submitter_history" },
    ],
    settings: [],
    rate_limits: [{ key: { expiresAt: 1 }, name: "window_ttl", expireAfterSeconds: 0 }],
    audit_logs: [
      { key: { entity: 1, entityId: 1, createdAt: -1 }, name: "entity_history" },
      { key: { actorId: 1, createdAt: -1 }, name: "actor_history" },
    ],
    redirects: [{ key: { fromPath: 1 }, name: "fromPath_unique", unique: true }],
  };
}
