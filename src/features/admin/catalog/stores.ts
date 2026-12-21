import "server-only";
import { ObjectId, type Db, type Filter } from "mongodb";
import { col } from "@/lib/db/collections";
import { clampLimit, isDuplicateKeyError } from "@/lib/db/model-helpers";
import { isValidPublicId } from "@/lib/ids";
import { buildStoreSearchKeys, directoryBucket, escapeRegex, normalizeCouponCode, normalizeDomain, normalizeSearchText } from "@/lib/text";
import type { CouponDoc } from "@/features/coupons/model";
import { activeCouponFilter } from "@/features/coupons/repository";
import type { FieldError, StoreRow } from "@/features/import/rows";
import { appendAuditLog } from "@/features/admin/audit-repository";
import { recordMove } from "@/features/redirects/repository";
import { storeDocSchema, type StoreDoc } from "@/features/stores/model";
import { createStore } from "@/features/stores/repository";
import { recomputeStoreStats } from "@/features/stores/stats";
import { moveStoreDailyStatistics } from "@/features/analytics/merge";
import { analyticsReady } from "@/lib/auth/readiness";
import { compact, diff, PAGE_SIZE } from "./shared";
import type { SaveResult } from "./categories";

export const storePath = (slug: string) => `/store/${slug}/`;

export type AdminStoreRow = Pick<StoreDoc, "_id" | "publicId" | "name" | "slug" | "domain" | "status" | "categoryIds" | "stats" | "updatedAt" | "featuredOnHome">;

export type StoreListQuery = { q?: string; status?: string; category?: string; page?: number };

/** Admin merchant list: every status, searchable by name, alias or domain; 50 per page. */
export async function listAdminStores(db: Db, query: StoreListQuery): Promise<{ rows: AdminStoreRow[]; total: number; page: number; pages: number }> {
  const filter: Filter<StoreDoc> = {};
  if (query.status && ["published", "draft", "disabled", "pending_review", "rejected"].includes(query.status)) filter.status = query.status as StoreDoc["status"];
  if (query.category && /^[0-9a-f]{24}$/.test(query.category)) filter.categoryIds = new ObjectId(query.category);
  const q = normalizeSearchText(query.q ?? "").slice(0, 64);
  // Search keys are normalized names, aliases and domains; the pattern is escaped (no regex injection).
  if (q) filter.searchKeys = { $regex: escapeRegex(q) };
  const total = await col(db, "stores").countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, query.page ?? 1), pages);
  const rows = await col(db, "stores")
    .find<AdminStoreRow>(filter, { projection: { publicId: 1, name: 1, slug: 1, domain: 1, status: 1, categoryIds: 1, stats: 1, updatedAt: 1, featuredOnHome: 1 } })
    .sort({ name: 1 })
    .collation({ locale: "en", strength: 2 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE)
    .toArray();
  return { rows, total, page, pages };
}

export async function findStoreByPublicId(db: Db, publicId: string): Promise<StoreDoc | null> {
  if (!isValidPublicId(publicId)) return null;
  return col(db, "stores").findOne({ publicId });
}

/** Every store as a picker option (all statuses), A–Z, bounded. */
export async function loadStoreOptions(db: Db, limit = 5000): Promise<{ id: string; publicId: string; name: string; slug: string; status: StoreDoc["status"] }[]> {
  const rows = await col(db, "stores")
    .find({}, { projection: { publicId: 1, name: 1, slug: 1, status: 1 } })
    .sort({ name: 1 })
    .collation({ locale: "en", strength: 2 })
    .limit(clampLimit(limit, 5000, 10_000))
    .toArray();
  return rows.map((r) => ({ id: r._id.toHexString(), publicId: r.publicId, name: r.name, slug: r.slug, status: r.status }));
}

/** `logoMediaId`: undefined keeps the current logo, null removes it (D-080). */
export type StoreInput = { row: StoreRow; categoryIds: ObjectId[]; seo?: StoreDoc["seo"]; logoMediaId?: ObjectId | null };

const STORE_KEYS = ["name", "slug", "websiteUrl", "domain", "aliases", "description", "categoryIds", "status", "featuredOnHome", "featuredOrder", "logoUrl", "logoMediaId", "seo"] as const;

function duplicateField(err: unknown): FieldError | null {
  if (!isDuplicateKeyError(err)) return null;
  const key = (err as { keyPattern?: Record<string, unknown> }).keyPattern ?? {};
  if (key.slug) return { field: "slug", message: "is already used by another store" };
  if (key.domain) return { field: "website_url", message: "uses a domain that another store already has. Merge the two stores instead" };
  return null;
}

/**
 * Creates or updates a merchant. Derived fields (domain, search keys,
 * directory letter) are recomputed here, never taken from the form. Counters
 * (`stats`) are never edited. A published store whose slug changes leaves a
 * 301 redirect from the old address.
 */
export async function saveStore(db: Db, existing: StoreDoc | null, expected: Date | null, input: StoreInput, now = new Date()): Promise<SaveResult<StoreDoc>> {
  const { row } = input;
  const fields = compact({
    name: row.name,
    slug: row.slug,
    websiteUrl: row.websiteUrl,
    status: row.status,
    aliases: row.aliases,
    categoryIds: input.categoryIds,
    description: row.description,
    featuredOnHome: row.featuredOnHome,
    featuredOrder: row.featuredOrder,
    logoUrl: row.logoUrl,
    seo: input.seo,
    ...(input.logoMediaId ? { logoMediaId: input.logoMediaId } : {}),
  });
  try {
    if (!existing) {
      const doc = await createStore(db, fields as Parameters<typeof createStore>[1], now);
      return { ok: true, doc, audit: diff(null, doc, STORE_KEYS), touchedPaths: [] };
    }
    if (!expected) return { ok: false, conflict: true };
    const domain = normalizeDomain(fields.websiteUrl);
    // Optional fields cleared in the form are removed, not kept from the old record.
    const cleared: Record<string, undefined> = {
      description: undefined,
      featuredOrder: undefined,
      logoUrl: undefined,
      seo: undefined,
      domain: undefined,
      ...(input.logoMediaId === null ? { logoMediaId: undefined } : {}),
    };
    const merged = compact({
      ...existing,
      ...cleared,
      ...fields,
      ...(domain ? { domain } : {}),
      searchKeys: buildStoreSearchKeys(fields.name, fields.aliases, domain),
      directoryBucket: directoryBucket(fields.name),
      updatedAt: now,
    });
    const doc = storeDocSchema.parse(merged);
    const res = await col(db, "stores").replaceOne({ _id: existing._id, updatedAt: expected }, doc);
    if (res.matchedCount !== 1) return { ok: false, conflict: true };
    const touchedPaths: string[] = [];
    if (existing.slug !== doc.slug && existing.status === "published") {
      await recordMove(db, storePath(existing.slug), storePath(doc.slug), now);
      touchedPaths.push(storePath(existing.slug));
    }
    return { ok: true, doc, audit: diff(existing, doc, STORE_KEYS), touchedPaths };
  } catch (err) {
    const field = duplicateField(err);
    if (field) return { ok: false, fieldErrors: [field] };
    throw err;
  }
}

/* ---------------------------------- merge --------------------------------- */

export type MergePreview = {
  coupons: number;
  deals: number;
  reviews: number;
  reviewConflicts: number;
  savedItems: number;
  affiliateLinks: number;
  conflictingCodes: string[];
};

/**
 * What merging `source` into `target` would move. Live coupons with the same
 * code on both stores block the merge: staff must decide which one stays
 * first (PHASE_8_PLAN §4.2). Codes are compared normalized and never shown,
 * only the offer IDs.
 */
export async function previewMerge(db: Db, source: StoreDoc, target: StoreDoc, now = new Date()): Promise<MergePreview> {
  const live: Filter<CouponDoc> = { ...activeCouponFilter(now), status: { $in: ["published", "draft", "pending_review"] } };
  const [sourceCodes, targetCodes] = await Promise.all(
    [source, target].map((s) =>
      col(db, "coupons")
        .find({ ...live, storeId: s._id, codeNormalized: { $type: "string" } }, { projection: { offerId: 1, codeNormalized: 1 } })
        .limit(2000)
        .toArray(),
    ),
  );
  const targetSet = new Set(targetCodes!.map((c) => c.codeNormalized));
  const conflictingCodes = sourceCodes!.filter((c) => targetSet.has(c.codeNormalized)).map((c) => c.offerId);
  const targetReviewers = await col(db, "reviews").distinct("userId", { storeId: target._id });
  const [coupons, deals, reviews, reviewConflicts, savedItems, affiliateLinks] = await Promise.all([
    col(db, "coupons").countDocuments({ storeId: source._id }),
    col(db, "deals").countDocuments({ storeId: source._id }),
    col(db, "reviews").countDocuments({ storeId: source._id, userId: { $nin: targetReviewers } }),
    col(db, "reviews").countDocuments({ storeId: source._id, userId: { $in: targetReviewers } }),
    col(db, "saved_items").countDocuments({ kind: "store", targetId: source._id }),
    col(db, "affiliate_links").countDocuments({ storeId: source._id }),
  ]);
  return { coupons, deals, reviews, reviewConflicts, savedItems, affiliateLinks, conflictingCodes };
}

export type MergeResult = { ok: true; moved: MergePreview } | { ok: false; reason: "same_store" | "target_disabled" | "conflicting_codes" | "changed"; conflictingCodes?: string[] };

/**
 * Merges a duplicate store into the store that stays (D-078), in one
 * transaction: coupons, deals, verification records, click records, per-store
 * daily statistics (added into the target's rows, D-082), submissions and
 * affiliate links move; reviews and saved stores move unless
 * that person already has one on the target (those stay with the disabled
 * duplicate, hidden, so no shopper content is deleted). The duplicate is
 * disabled (not deleted), its name becomes an alias of the target, and its
 * address 301-redirects to the target. Counters are then recomputed from records.
 */
export async function mergeStores(db: Db, source: StoreDoc, target: StoreDoc, actorId: ObjectId, now = new Date()): Promise<MergeResult> {
  if (source._id.equals(target._id)) return { ok: false, reason: "same_store" };
  if (target.status === "disabled") return { ok: false, reason: "target_disabled" };
  const preview = await previewMerge(db, source, target, now);
  if (preview.conflictingCodes.length) return { ok: false, reason: "conflicting_codes", conflictingCodes: preview.conflictingCodes };

  // Checked before the transaction: a write inside it would create a missing
  // collection implicitly, without its validator.
  const moveStatistics = await analyticsReady(db);
  const session = db.client.startSession();
  let changed = false;
  class Changed extends Error {}
  try {
    await session.withTransaction(async () => {
      const opts = { session };
      const move = { $set: { storeId: target._id } };
      const aliases = [...new Set([...target.aliases, ...(source.name.toLowerCase() === target.name.toLowerCase() ? [] : [source.name]), ...source.aliases])].slice(0, 30);
      const t = await col(db, "stores").updateOne(
        { _id: target._id, updatedAt: target.updatedAt },
        { $set: { aliases, searchKeys: buildStoreSearchKeys(target.name, aliases, target.domain), updatedAt: now } },
        opts,
      );
      const s = await col(db, "stores").updateOne({ _id: source._id, updatedAt: source.updatedAt }, { $set: { status: "disabled", featuredOnHome: false, updatedAt: now } }, opts);
      // Either store changed since the editor loaded it: nothing is written.
      if (t.matchedCount !== 1 || s.matchedCount !== 1) throw new Changed();
      const moveStamped = { $set: { storeId: target._id, updatedAt: now } };
      await col(db, "coupons").updateMany({ storeId: source._id }, moveStamped, opts);
      await col(db, "deals").updateMany({ storeId: source._id }, moveStamped, opts);
      await col(db, "coupon_verifications").updateMany({ storeId: source._id }, move, opts);
      await col(db, "click_events").updateMany({ storeId: source._id }, move, opts);
      if (moveStatistics) await moveStoreDailyStatistics(db, source._id, target._id, now, session);
      await col(db, "submissions").updateMany({ storeId: source._id }, move, opts);
      // Store-level affiliate links (D-079): one active link per scope. The
      // duplicate's links move but are switched off, unless the store that
      // stays has none, in which case the duplicate's current link keeps working.
      const keepLink = !target.affiliateLinkId && source.affiliateLinkId ? source.affiliateLinkId : undefined;
      const storeLevel = { storeId: source._id, couponId: { $exists: false }, dealId: { $exists: false } };
      await col(db, "affiliate_links").updateMany(
        keepLink ? { ...storeLevel, _id: { $ne: keepLink } } : storeLevel,
        { $set: { storeId: target._id, active: false, updatedAt: now } },
        opts,
      );
      await col(db, "affiliate_links").updateMany({ storeId: source._id }, moveStamped, opts);
      if (keepLink) await col(db, "stores").updateOne({ _id: target._id }, { $set: { affiliateLinkId: keepLink } }, opts);
      const targetReviewers = await col(db, "reviews").distinct("userId", { storeId: target._id }, opts);
      await col(db, "reviews").updateMany({ storeId: source._id, userId: { $nin: targetReviewers } }, moveStamped, opts);
      const targetSavers = await col(db, "saved_items").distinct("userId", { kind: "store", targetId: target._id }, opts);
      await col(db, "saved_items").updateMany({ kind: "store", targetId: source._id, userId: { $nin: targetSavers } }, { $set: { targetId: target._id } }, opts);
      await recordMove(db, storePath(source.slug), storePath(target.slug), now, session);
      await appendAuditLog(
        db,
        {
          actorId,
          action: "store.merge",
          entity: "store",
          entityId: target.publicId,
          before: { duplicate: source.publicId, duplicateSlug: source.slug, duplicateStatus: source.status },
          after: { duplicateStatus: "disabled", redirect: `${storePath(source.slug)} → ${storePath(target.slug)}`, moved: { coupons: preview.coupons, deals: preview.deals, reviews: preview.reviews, reviewsLeft: preview.reviewConflicts, savedItems: preview.savedItems, affiliateLinks: preview.affiliateLinks } },
        },
        now,
        session,
      );
    });
  } catch (err) {
    if (!(err instanceof Changed)) throw err;
    changed = true;
  } finally {
    await session.endSession();
  }
  if (changed) return { ok: false, reason: "changed" };
  await recomputeStoreStats(db, target._id, now);
  await recomputeStoreStats(db, source._id, now);
  return { ok: true, moved: preview };
}

/** For the coupon form: does another live coupon of this store use this code? */
export async function duplicateCodeOfferIds(db: Db, storeId: ObjectId, code: string, exceptId: ObjectId | null, now = new Date()): Promise<string[]> {
  const rows = await col(db, "coupons")
    .find(
      {
        storeId,
        codeNormalized: normalizeCouponCode(code),
        status: { $in: ["published", "pending_review", "draft"] },
        $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
        ...(exceptId ? { _id: { $ne: exceptId } } : {}),
      },
      { projection: { offerId: 1 } },
    )
    .limit(10)
    .toArray();
  return rows.map((r) => r.offerId);
}
