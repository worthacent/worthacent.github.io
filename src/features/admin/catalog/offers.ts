import "server-only";
import { ObjectId, type Db, type Filter } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDuplicateKeyError } from "@/lib/db/model-helpers";
import { isValidPublicId } from "@/lib/ids";
import { escapeRegex, normalizeCouponCode } from "@/lib/text";
import { couponDocSchema, type CouponDoc } from "@/features/coupons/model";
import { createCoupon, DuplicateCouponError } from "@/features/coupons/repository";
import { computeDiscountPercent, dealDocSchema, type DealDoc } from "@/features/deals/model";
import { createDeal } from "@/features/deals/repository";
import { dealPath } from "@/features/deal-pages/seo";
import type { CouponRow, DealRow } from "@/features/import/rows";
import { recordMove } from "@/features/redirects/repository";
import type { SaveResult } from "./categories";
import { duplicateCodeOfferIds } from "./stores";
import { compact, diff, PAGE_SIZE } from "./shared";

/* ------------------------------ list filters ------------------------------ */

export const OFFER_STATES = ["active", "scheduled", "expired"] as const;
export type OfferListQuery = { q?: string; status?: string; state?: string; store?: string; page?: number };

function listFilter<T extends { status: string; startsAt?: Date; expiresAt?: Date; storeId: ObjectId }>(query: OfferListQuery, now: Date, titleField: string, storeId: ObjectId | null): Filter<T> {
  const and: Filter<T>[] = [];
  if (query.status && ["published", "draft", "disabled", "pending_review", "rejected"].includes(query.status)) and.push({ status: query.status } as Filter<T>);
  if (query.state === "expired") and.push({ expiresAt: { $lte: now } } as Filter<T>);
  if (query.state === "scheduled") and.push({ startsAt: { $gt: now } } as Filter<T>);
  if (query.state === "active") {
    and.push({ $or: [{ startsAt: { $exists: false } }, { startsAt: { $lte: now } }] } as Filter<T>);
    and.push({ $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] } as Filter<T>);
  }
  if (storeId) and.push({ storeId } as Filter<T>);
  const q = (query.q ?? "").trim().slice(0, 64);
  if (q) and.push({ [titleField]: { $regex: escapeRegex(q), $options: "i" } } as Filter<T>);
  return (and.length ? { $and: and } : {}) as Filter<T>;
}

async function storeFilterId(db: Db, slug: string | undefined): Promise<ObjectId | null | "none"> {
  if (!slug) return null;
  const s = await col(db, "stores").findOne({ slug }, { projection: { _id: 1 } });
  return s?._id ?? "none";
}

async function storeNames(db: Db, ids: ObjectId[]): Promise<Map<string, { name: string; slug: string }>> {
  const rows = ids.length ? await col(db, "stores").find({ _id: { $in: ids } }, { projection: { name: 1, slug: 1 } }).toArray() : [];
  return new Map(rows.map((r) => [r._id.toHexString(), { name: r.name, slug: r.slug }]));
}

/* --------------------------------- coupons -------------------------------- */

export type AdminCouponRow = Pick<CouponDoc, "offerId" | "title" | "offerType" | "status" | "startsAt" | "expiresAt" | "featured" | "staffPick" | "verification" | "updatedAt"> & {
  hasCode: boolean;
  storeName: string;
  storeSlug: string;
};

export async function listAdminCoupons(db: Db, query: OfferListQuery, now = new Date()) {
  const sid = await storeFilterId(db, query.store);
  if (sid === "none") return { rows: [] as AdminCouponRow[], total: 0, page: 1, pages: 1 };
  const filter = listFilter<CouponDoc>(query, now, "title", sid);
  const total = await col(db, "coupons").countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, query.page ?? 1), pages);
  const docs = await col(db, "coupons")
    .find(filter, { projection: { offerId: 1, storeId: 1, title: 1, offerType: 1, status: 1, startsAt: 1, expiresAt: 1, featured: 1, staffPick: 1, verification: 1, updatedAt: 1, codeNormalized: 1 } })
    .sort({ updatedAt: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE)
    .toArray();
  const names = await storeNames(db, [...new Set(docs.map((d) => d.storeId.toHexString()))].map((h) => new ObjectId(h)));
  const rows: AdminCouponRow[] = docs.map((d) => {
    const s = names.get(d.storeId.toHexString());
    return {
      offerId: d.offerId,
      title: d.title,
      offerType: d.offerType,
      status: d.status,
      ...(d.startsAt ? { startsAt: d.startsAt } : {}),
      ...(d.expiresAt ? { expiresAt: d.expiresAt } : {}),
      featured: d.featured,
      staffPick: d.staffPick,
      verification: d.verification,
      updatedAt: d.updatedAt,
      hasCode: Boolean(d.codeNormalized),
      storeName: s?.name ?? "Unknown store",
      storeSlug: s?.slug ?? "",
    };
  });
  return { rows, total, page, pages };
}

export async function findCouponByOfferId(db: Db, offerId: string): Promise<CouponDoc | null> {
  if (!isValidPublicId(offerId)) return null;
  return col(db, "coupons").findOne({ offerId });
}

const COUPON_KEYS = [
  "storeId", "title", "offerType", "code", "discount", "minSpend", "description", "restrictions", "eligibility", "products",
  "appliesTo", "stacking", "destinationUrl", "startsAt", "expiresAt", "status", "featured", "staffPick", "occasions", "audiences",
] as const;

/**
 * Creates or updates a coupon. Verification is never set here: new coupons
 * start "not verified yet" and the summary only changes through verification
 * records (§22). A live coupon with the same code at the same store is
 * refused (duplicate detection, D-045 rules).
 */
export async function saveCoupon(db: Db, existing: CouponDoc | null, expected: Date | null, row: CouponRow, storeId: ObjectId, actorId: ObjectId, now = new Date()): Promise<SaveResult<CouponDoc> & { duplicates?: string[] }> {
  if (row.code) {
    const dupes = await duplicateCodeOfferIds(db, storeId, row.code, existing?._id ?? null, now);
    if (dupes.length) return { ok: false, fieldErrors: [{ field: "code", message: `is already used by a live coupon of this store (offer ${dupes.join(", ")})` }], duplicates: dupes };
  }
  const { storeSlug: _s, offerId: _o, occasions, audiences, ...fields } = row;
  void _s;
  void _o;
  const values = compact({ ...fields, occasions: occasions.length ? occasions : undefined, audiences: audiences.length ? audiences : undefined, storeId });
  try {
    if (!existing) {
      const doc = await createCoupon(db, { ...(values as Omit<typeof values, "storeId">), storeId, source: "admin", createdBy: actorId }, now);
      return { ok: true, doc, audit: diff(null, doc, COUPON_KEYS), touchedPaths: [] };
    }
    if (!expected) return { ok: false, conflict: true };
    const cleared = Object.fromEntries(COUPON_KEYS.map((k) => [k, undefined]));
    const merged = compact({
      ...existing,
      ...cleared,
      codeNormalized: undefined,
      ...values,
      ...(values.code ? { codeNormalized: normalizeCouponCode(values.code) } : {}),
      updatedAt: now,
    });
    const doc = couponDocSchema.parse(merged);
    const res = await col(db, "coupons").replaceOne({ _id: existing._id, updatedAt: expected }, doc);
    if (res.matchedCount !== 1) return { ok: false, conflict: true };
    return { ok: true, doc, audit: diff(existing, doc, COUPON_KEYS), touchedPaths: [] };
  } catch (err) {
    if (err instanceof DuplicateCouponError) return { ok: false, fieldErrors: [{ field: "code", message: `is already used by a live coupon of this store (offer ${err.duplicates.join(", ")})` }] };
    throw err;
  }
}

/* ---------------------------------- deals --------------------------------- */

export type AdminDealRow = Pick<DealDoc, "publicId" | "slug" | "title" | "productName" | "status" | "startsAt" | "expiresAt" | "featured" | "labels" | "price" | "discountPercent" | "updatedAt"> & {
  storeName: string;
  storeSlug: string;
  hasImage: boolean;
};

export async function listAdminDeals(db: Db, query: OfferListQuery, now = new Date()) {
  const sid = await storeFilterId(db, query.store);
  if (sid === "none") return { rows: [] as AdminDealRow[], total: 0, page: 1, pages: 1 };
  const filter = listFilter<DealDoc>(query, now, "title", sid);
  const total = await col(db, "deals").countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, query.page ?? 1), pages);
  const docs = await col(db, "deals")
    .find(filter)
    .sort({ updatedAt: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE)
    .toArray();
  const names = await storeNames(db, [...new Set(docs.map((d) => d.storeId.toHexString()))].map((h) => new ObjectId(h)));
  const rows: AdminDealRow[] = docs.map((d) => {
    const s = names.get(d.storeId.toHexString());
    return {
      publicId: d.publicId,
      slug: d.slug,
      title: d.title,
      productName: d.productName,
      status: d.status,
      ...(d.startsAt ? { startsAt: d.startsAt } : {}),
      ...(d.expiresAt ? { expiresAt: d.expiresAt } : {}),
      featured: d.featured,
      labels: d.labels,
      ...(d.price ? { price: d.price } : {}),
      ...(d.discountPercent !== undefined ? { discountPercent: d.discountPercent } : {}),
      updatedAt: d.updatedAt,
      storeName: s?.name ?? "Unknown store",
      storeSlug: s?.slug ?? "",
      hasImage: d.images.length > 0,
    };
  });
  return { rows, total, page, pages };
}

export async function findDealByPublicId(db: Db, publicId: string): Promise<DealDoc | null> {
  if (!isValidPublicId(publicId)) return null;
  return col(db, "deals").findOne({ publicId });
}

const DEAL_KEYS = [
  "storeId", "slug", "title", "productName", "destinationUrl", "price", "discountPercent", "description", "reasons", "images",
  "labels", "categoryIds", "startsAt", "expiresAt", "status", "featured", "occasions", "audiences",
] as const;

/**
 * Creates or updates a deal. The discount percentage is always computed from
 * the two prices (§17). Images: an approved-host URL only until the media
 * library (milestone 8D); `removeImage` clears them. A published deal whose
 * slug changes leaves a 301 redirect.
 */
export async function saveDeal(
  db: Db,
  existing: DealDoc | null,
  expected: Date | null,
  row: DealRow,
  input: { storeId: ObjectId; categoryIds: ObjectId[]; removeImage: boolean; actorId: ObjectId; libraryImage?: { mediaId: ObjectId; alt: string } | null },
  now = new Date(),
): Promise<SaveResult<DealDoc>> {
  const { storeSlug: _s, categoryRefs: _c, image, occasions, audiences, ...fields } = row;
  void _s;
  void _c;
  // Priority: an approved-host URL, then a media-library image (D-080), then
  // removal, then the current images. `libraryImage: null` means "None" was
  // chosen in the picker, which drops a library image but keeps a URL image.
  const images = image
    ? [image]
    : input.libraryImage
      ? [input.libraryImage]
      : input.removeImage
        ? []
        : input.libraryImage === null
          ? (existing?.images ?? []).filter((i) => !i.mediaId)
          : (existing?.images ?? []);
  const values = compact({
    ...fields,
    images,
    categoryIds: input.categoryIds,
    occasions: occasions.length ? occasions : undefined,
    audiences: audiences.length ? audiences : undefined,
    storeId: input.storeId,
  });
  try {
    if (!existing) {
      const doc = await createDeal(db, { ...(values as Omit<typeof values, "storeId">), storeId: input.storeId, createdBy: input.actorId }, now);
      return { ok: true, doc, audit: diff(null, doc, DEAL_KEYS), touchedPaths: [] };
    }
    if (!expected) return { ok: false, conflict: true };
    const cleared = Object.fromEntries(DEAL_KEYS.map((k) => [k, undefined]));
    const pct = computeDiscountPercent(values.price?.originalMinor, values.price?.saleMinor);
    const merged = compact({ ...existing, ...cleared, ...values, discountPercent: pct, updatedAt: now });
    const doc = dealDocSchema.parse(merged);
    const res = await col(db, "deals").replaceOne({ _id: existing._id, updatedAt: expected }, doc);
    if (res.matchedCount !== 1) return { ok: false, conflict: true };
    const touchedPaths: string[] = [];
    if (existing.slug !== doc.slug && existing.status === "published") {
      await recordMove(db, dealPath(existing.slug), dealPath(doc.slug), now);
      touchedPaths.push(dealPath(existing.slug));
    }
    return { ok: true, doc, audit: diff(existing, doc, DEAL_KEYS), touchedPaths };
  } catch (err) {
    if (isDuplicateKeyError(err) && (err as { keyPattern?: Record<string, unknown> }).keyPattern?.slug) {
      return { ok: false, fieldErrors: [{ field: "slug", message: "is already used by another deal" }] };
    }
    throw err;
  }
}
