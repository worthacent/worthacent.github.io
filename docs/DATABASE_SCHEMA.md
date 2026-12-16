# WorthACent — MongoDB Collection & Indexing Strategy (proposed)

Status: **approved 2026-12-12, implemented in Phase 1.** The source of truth is now the code: Zod models in `src/features/*/model.ts`, `$jsonSchema` validators in `src/lib/db/validators.ts`, indexes in `src/lib/db/indexes.ts`. They are applied idempotently by `npm run db:init` and checked by `npm run db:check`. This document explains the design. Where it differs from the code, the code wins, and this file must be updated.

## Conventions

- **IDs:** `_id` is an ObjectId. Records that appear publicly also get a random `publicId` (12-character base62, unique index), for example `offerId` in `?offer=`. This avoids exposing the creation-time ordering that ObjectIds leak, and keeps internal IDs stable if public IDs are ever rotated.
- **Timestamps:** `createdAt` and `updatedAt` are BSON `Date` values in UTC, set by the repository layer. Event times are recorded as the server's time, never the client's.
- **Money:** integer minor units (`amountMinor: 1999`) plus an ISO-4217 `currency` field. No floating-point prices.
- **Status fields:** strings validated by `$jsonSchema` `enum`.
- **Validation:** two layers. Zod runs in the application. Collection-level `$jsonSchema` (`validationLevel: strict`, `validationAction: error`) protects against bugs and manual writes.
- **Soft delete:** content uses `status: disabled`. Hard deletion applies to user accounts on request (see Retention).

## Embed vs. reference decisions

| Data | Decision | Why |
|---|---|---|
| Store shopping policies, SEO metadata, aliases | **Embedded** in `stores` | Always read together with the store. Small and bounded. |
| Category SEO metadata | Embedded in `categories` | Same reason. |
| Store ↔ category | `stores.categoryIds[]` array of references (multikey index) | Many-to-many. A store has few categories; a category may have thousands of stores, so the array goes on the store side. |
| Coupons, deals | **Separate collections** referencing `storeId` | Unbounded per store, queried and paginated on their own, frequently updated. |
| Verifications, votes, clicks | **Separate collections** | Unbounded, append-only event data. |
| Coupon verification summary | **Denormalized** onto `coupons.verification` (`status`, `lastVerifiedAt`, `successCount`, `failureCount`, `lastSuccessAt`, `lastFailureAt`) | Store pages need it without an aggregation per card. Updated in the same service call as each new verification record. |
| Store counters (active coupons, verified count, best discount, rating) | Denormalized onto `stores.stats`, recomputed by a service function after relevant writes | Needed on every store card. Recomputed from source records, never incremented blindly, so the values cannot drift. |
| `seo_metadata` (separate collection in §21) | **Only for static and system pages** (home, `/deals/`, legal pages). Entity SEO is embedded in the entity. | Avoids two sources of truth for store or category SEO. |
| `submissions` | Separate collection, with type-specific `payload` validated by Zod per type | Keeps unmoderated user claims physically separate from published records (§18). Approval **creates** the coupon, deal or review record and links it via `resultId`. |

## Collections

Field lists are abbreviated, and the Zod schemas will be authoritative. **(u)** = unique index.

### `users`
The exact shape depends on the auth provider (O-4). Planned fields: `email` (normalized lowercase), `emailVerified`, `displayName`, `role` (`user|moderator|editor|admin|super_admin`), `status` (`active|suspended|deleted`), `imageMediaId`, timestamps. "Visitor" is the absence of a session, not a stored role.
Indexes: `email` (u), `role`, `status`.

### `stores`
`publicId`, `name`, `slug`, `domain`, `websiteUrl`, `affiliateLinkId?`, `logoMediaId?`, `description`, `categoryIds[]`, `aliases[]`, `searchKeys[]`, `directoryBucket` (`a`–`z` or `0-9`, for A–Z pages), `policies{shipping, returns, payment, verifiedAt?}`, `seo{title?, description?, canonical?, noindex?}`, `status`, `featuredOnHome`, `featuredOrder?`, `stats{activeCoupons, verifiedCoupons, activeDeals, bestDiscount?, ratingAvg?, ratingCount, lastVerifiedAt?}`, timestamps.

Indexes:
- `slug` (u), `domain` (u, sparse), `publicId` (u)
- `{status, directoryBucket, name}` for the A–Z directory
- `{status, categoryIds, "stats.activeCoupons": -1}` for category pages
- `{status, featuredOnHome, featuredOrder}` for homepage cards
- `{status, "stats.verifiedCoupons": -1, "stats.lastVerifiedAt": -1}` (`verified_ranking`): homepage "Popular verified stores" candidates (Phase 3, D-052)
- Phase 3 field: `logoUrl?`, an https URL on an owner-approved image host only (`src/config/images.ts`, empty today). `stats` is recomputed from records by `recomputeStoreStats()` after imports and verification writes; numbers SHOWN on the homepage are computed live at query time (D-052).
- `searchKeys` (multikey), used by anchored prefix autocomplete
- text index on `{name, aliases, description}` with weights, for the results page

### `categories`
`name`, `slug`, `parentId?`, `description`, `icon?`, `imageMediaId?`, `order`, `status`, `seo{}`, timestamps.
Indexes: `{parentId, slug}` (u). Subcategory slugs are unique within their parent. `{status, parentId, order}`.

### `coupons`
`offerId` (u, public), `storeId`, `code?` (absent for sale or direct offers), `codeNormalized?` (uppercase, trimmed), `offerType` (`percent|fixed|free_shipping|bogo|free_gift|starting_price|sale|other`), `title` (≤100 chars), `description?`, `discount{value?, unit?, currency?}`, `minSpend?{amountMinor, currency}`, `restrictions?`, `eligibility?`, `appliesTo` (`storewide|specific`), `products?`, `stacking?` (`yes|no|unknown`), `affiliateLinkId?`, `destinationUrl?`, `startsAt?`, `expiresAt?`, `status` (publication), `verification{status, lastVerifiedAt?, lastSuccessAt?, successCount, failCount}`, `featured`, `staffPick`, `source` (`admin|submission|merchant|import`), `submissionId?`, `createdBy`, timestamps.

Indexes:
- `offerId` (u)
- `{storeId, status, expiresAt}` for the store page listing
- `{status, featured, "verification.status", expiresAt}` (`home_featured`): designed for homepage "Today's best". **No longer used by the homepage since D-053**; kept until the owner approves removing it
- `{status, "verification.status", featured: -1, "verification.lastSuccessAt": -1}` (`best_candidates`): homepage featured-coupon candidates, read in index order with no in-memory sort (Phase 3 round 2, D-053)
- `{storeId, codeNormalized}` for duplicate detection (see rules)
- `{status, expiresAt}` for the expiry sweep
- `{status, createdAt: -1}` (`latest_published`): homepage activity, newly published coupons (Phase 3)

### `deals`
`publicId` (u), `slug` (u), `storeId`, `categoryIds[]`, `productName`, `title`, `description`, `reasons?`, `images[]` (`{mediaId?, url?, alt}`: exactly one of `mediaId` or an approved-host `url`, Phase 3), `price{originalMinor?, saleMinor?, currency}`, `discountPercent?` (**computed only** when both prices are valid and original > sale), `couponId?`, `destinationUrl`, `affiliateLinkId?`, `labels[]`, `startsAt?`, `expiresAt?`, `status`, `featured`, `submissionId?`, `createdBy`, timestamps.
Indexes: `slug` (u), `publicId` (u), `{status, createdAt: -1}`, `{status, storeId, createdAt: -1}`, `{status, categoryIds, createdAt: -1}`, `{status, featured, createdAt: -1}`, `{status, expiresAt}`.

### `reviews`
`storeId`, `userId`, `rating` (1–5 integer), `title`, `body`, `status` (`pending|approved|rejected|removed`), `evidenceMediaId?`, `helpful{up, down}` (if approved), `reportCount`, timestamps.
Indexes: `{storeId, status, createdAt: -1}`, `{userId, createdAt: -1}`, and `{storeId, userId}`, **non-unique** until the one-review-per-store rule is decided (O-13).

### `coupon_verifications`
`couponId`, `storeId`, `source` (`admin|merchant|community_checkout`; `automated` is deliberately absent until automated testing is approved and built), `result` (`success|failure`), `evidenceMediaId?`, `actorId?`, `verifiedAt`, `details?`, `evidenceStatus` (`none|pending|accepted|rejected`), `createdAt`.
Indexes: `{couponId, verifiedAt: -1}`, `{storeId, verifiedAt: -1}`, `{verifiedAt: -1}` (live feed).

### `coupon_votes`: the "Did this code work?" feedback
`couponId`, `voterKey` (`u:{userId}`, or `a:{hmac(anonymous cookie id)}` if guest voting is approved), `vote` (`worked|failed`), `createdAt`, `updatedAt`, `flagged`.
Indexes: `{couponId, voterKey}` (u), which means one vote per voter per coupon and a repeat vote updates the existing one. Also `{couponId, createdAt: -1}`.
Votes are **community feedback**. They never set `verification.status` to `verified` on their own.

### `click_events`
`type` (`coupon_reveal|deal_out|store_visit`), `storeId`, `couponId?`, `dealId?`, `affiliateLinkId?`, `destinationKind` (`offer_affiliate|store_affiliate|store_url|deal_url`), `dedupeKey` (salted daily hash, no raw IP or user-agent stored, see O-17), `createdAt`.
Indexes: `{storeId, createdAt}`, `{couponId, createdAt}`, TTL on `createdAt` (proposed 90 days), and `{dedupeKey, couponId}` for counting unique clicks.
Long-term totals live in `daily_statistics`.

### `affiliate_links`
`storeId`, `couponId?`, `dealId?`, `network`, `url` (validated https, host on an allowlist per network/store), `active`, `campaign?`, `notes?`, timestamps.
Indexes: `{storeId, active}`, `{couponId}` (sparse).

### `submissions`
`type` (`coupon|deal|review`), `submitterId?` (guest submissions depend on O-5), `payload` (validated per type), `storeId?`, `duplicateOfId?`, `spamSignals{}`, `status` (`pending|approved|rejected`), `moderatorId?`, `moderationNotes?`, `resultId?`, timestamps.
Indexes: `{status, type, createdAt}`, `{submitterId, createdAt: -1}`.

### Supporting collections

| Collection | Purpose and key indexes |
|---|---|
| `saved_items` | `{userId, itemType, itemId}` (u) |
| `articles` | `slug` (u), `{status, publishedAt: -1}`, `{authorId}` |
| `authors` | `slug` (u). Only real people with owner-approved profiles. |
| `media` | Storage key, mime, size, dimensions, alt text, uploader, status. Storage backend depends on O-7. |
| `notifications` | `{userId, read, createdAt: -1}` |
| `settings` | Single documents keyed by `_id` (e.g. `homepage`, `verification_rules`) |
| `redirects` | `fromPath` (u), `toPath`, `code` (301/308), `active` |
| `audit_logs` | `actorId`, `action`, `entity`, `entityId`, `before`/`after` diff, `createdAt`. Index `{entity, entityId, createdAt}` and `{actorId, createdAt}`. Append-only, never deleted through the app. |
| `seo_metadata` | Static and system pages only. `path` (u). |
| `daily_statistics` | `{date, metric, storeId?}` (u). Aggregates used for charts and historical analytics. |
| `rate_limits` | `_id` = `{key}:{windowStart}`, `count`, `expiresAt` (TTL, ≤24 h). Keys are HMACs only (session, or daily-rotating IP HMAC; D-023). A record past `expiresAt` is ignored in code even before TTL removes it. |
| auth collections | As defined by the chosen provider |

## Phase 3 additions (D-052)
- `reviews`: index `{status, createdAt: -1}` (`latest_approved`) for the homepage reviews section.
- `coupon_votes`: index `{flagged, updatedAt: -1}` (`recent_feedback`) for the activity panel (feedback is labelled "not a verification").
- `settings` key `homepage`: section thresholds, item limits, activity window, ranking weights, group order and up to 3 pinned offer IDs. Validated by `homepageSettingsSchema`; invalid or missing values fall back to the defaults (D-044).
- `audit_logs`: imports write `import.create` / `import.update` with actor `import-cli`; coupon codes are never logged.
- Applied to the development database with `npm run db:init` on 2026-12-14 (indexes created, `stores` and `deals` validators updated; nothing dropped). `db:check`: schema matches code.

## Phase 7 additions (D-071; applying them to `worthacent_dev` is proposed in D-072)
The code (`src/lib/db/validators.ts`, `src/lib/db/indexes.ts`) is authoritative; Better Auth uses these collections through its MongoDB adapter but never builds indexes (the app's schema owns them).
- `users` (Better Auth): `name` (display name), `email` (lowercase), `emailVerified`, `role` (`user|moderator|admin`, default `user`; editor and super-admin roles are for Phase 8), timestamps. Index `email_unique`.
- `sessions`: `token`, `userId`, `expiresAt`, `ipAddress` (**always empty**: the validator allows only an empty string), `userAgent` (a coarse device label, ≤40 characters, never the raw User-Agent). Indexes `token_unique`, `user_sessions`, `expiry_ttl`.
- `accounts`: password credential per user (hash only). Indexes `user_accounts`, `provider_account_unique`.
- `verifications`: one-time tokens for password reset, stored **hashed**, expiring. Indexes `identifier_lookup`, `expiry_ttl`. Email confirmation links are signed and not stored.
- `saved_items`: `{userId, kind (coupon|deal|store), itemId}`, at most 500 per member. Indexes `user_item_unique`, `user_saved`.
- `notifications`: moderation decisions for the member; removed after 180 days. Indexes `user_notifications`, `retention_ttl`.
- `reviews`: new optional `authorName`, `editCount` (≤10), `moderationNotes`; new indexes `store_user_unique` (**one review per member per store**, O-13 decided) and `moderation_queue`. The older non-unique `store_user` index is kept.
- `submissions`: new optional `dedupeKey` (store plus code, title or link) and `moderatedAt`; new index `pending_dedupe_unique` (unique among pending submissions only). Guest submissions are not allowed (O-5 decided).
- Account deletion removes the member's sessions, credentials, reviews, saved items, notifications and pending or rejected submissions; published coupons and deals stay, without a name.

## Duplicate coupon detection
- **Same store and same normalized code** among coupons that are `published`/`pending` and not expired: blocked on admin create, and flagged as `duplicateOfId` on submissions.
- Without a code: same store, same `offerType` and `discount.value`, and a title similarity check. Flagged for review, never auto-rejected.
- This is enforced in the service layer, backed by the `{storeId, codeNormalized}` index. A partial unique index will be considered once the MongoDB server version is known (O-1), because partial-filter operator support differs between versions.

## Verification rules: **approved 2026-12-12**
The thresholds (30 days / 3 votes / 5 records) are stored in `settings._id = "verification_rules"` and are admin-editable. They are implemented as pure functions in `src/features/verification/rules.ts`.
1. A coupon becomes **Verified** when it has at least one `success` record from an `admin` or `merchant` source (or accepted `community_checkout` evidence), and no newer `failure` record from those sources.
2. **Stale:** if the last successful verification is older than **N days (proposed 30)**, the card shows "Last verified {date}" and the status displays as Unverified. History is kept.
3. **Recheck queue:** a coupon enters the admin recheck queue when it has a failed verification, or when it receives **≥ X (proposed 3)** "failed" community votes since its last verification.
4. **Conflicts:** the most recent trusted-source record wins. Both records stay visible in the history.
5. **Expired:** this state is derived when `expiresAt < now`. Expired coupons are removed from active queries and may appear only in a labeled "Expired" section.
6. **Success percentage** (if approved): `success ÷ (success + failure)` over eligible trusted records, shown only when the sample has at least **M records (proposed 5)**, and always with the sample size ("4 of 5 checks").
7. Community votes are shown separately ("12 people said this worked") and are never presented as verification.

## Retention (proposed)
- `click_events`: raw rows for 90 days (TTL), then aggregates in `daily_statistics` only.
- `rate_limits`: TTL with the window length.
- Account deletion: personal data is deleted. Approved reviews and submissions are either anonymized ("Former member") or removed, **per owner decision**. Audit logs keep the actor ID only.
- Rejected submissions: purged after a set period (proposed 180 days).

## Referential integrity
MongoDB has no foreign keys, so integrity is handled by the service layer:
- Disabling a store hides its coupons and deals through queries that join on `store.status`, without cascading deletes.
- Hard deletes of referenced entities are blocked while references exist. Store merges move child records, write an audit log, and add a redirect.
- An integrity-check script (Phase 11) reports orphaned references.
