import "server-only";
import { ObjectId, type Db, type Filter } from "mongodb";
import { col } from "@/lib/db/collections";
import { clampLimit, isDuplicateKeyError } from "@/lib/db/model-helpers";
import { generatePublicId, isValidPublicId } from "@/lib/ids";
import { normalizeCouponCode } from "@/lib/text";
import { couponDocSchema, UNVERIFIED_SUMMARY, type CouponDoc } from "@/features/coupons/model";

export type NewCoupon = Omit<
  CouponDoc,
  "_id" | "offerId" | "codeNormalized" | "verification" | "createdAt" | "updatedAt" | "featured" | "staffPick"
> &
  Partial<Pick<CouponDoc, "featured" | "staffPick">>;

/** Published, started and not expired, at `now`. */
export function activeCouponFilter(now: Date): Filter<CouponDoc> {
  return {
    status: "published",
    $and: [
      { $or: [{ startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
      { $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] },
    ],
  };
}

/**
 * Same store, same normalized code, still live or pending (not expired,
 * rejected or disabled). Used to block duplicates on admin create and to flag
 * submissions.
 */
export async function findDuplicateCouponCodes(db: Db, storeId: ObjectId, code: string, now = new Date()): Promise<Pick<CouponDoc, "_id" | "offerId" | "status">[]> {
  return col(db, "coupons")
    .find<Pick<CouponDoc, "_id" | "offerId" | "status">>(
      {
        storeId,
        codeNormalized: normalizeCouponCode(code),
        status: { $in: ["published", "pending_review", "draft"] },
        $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
      },
      { projection: { offerId: 1, status: 1 } },
    )
    .limit(10)
    .toArray();
}

export class DuplicateCouponError extends Error {
  constructor(public readonly duplicates: string[]) {
    super("A live coupon with this code already exists for this store");
    this.name = "DuplicateCouponError";
  }
}

/** Creates a coupon. New coupons always start unverified (verification only comes from records). */
export async function createCoupon(db: Db, input: NewCoupon, now = new Date()): Promise<CouponDoc> {
  if (input.code) {
    const dupes = await findDuplicateCouponCodes(db, input.storeId, input.code, now);
    if (dupes.length) throw new DuplicateCouponError(dupes.map((d) => d.offerId));
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    const doc = couponDocSchema.parse({
      ...input,
      _id: new ObjectId(),
      offerId: generatePublicId(),
      ...(input.code ? { codeNormalized: normalizeCouponCode(input.code) } : {}),
      verification: { ...UNVERIFIED_SUMMARY },
      featured: input.featured ?? false,
      staffPick: input.staffPick ?? false,
      createdAt: now,
      updatedAt: now,
    });
    try {
      await col(db, "coupons").insertOne(doc);
      return doc;
    } catch (err) {
      const keyPattern = (err as { keyPattern?: Record<string, unknown> }).keyPattern;
      if (!isDuplicateKeyError(err) || !keyPattern?.offerId) throw err;
    }
  }
  throw new Error("Could not allocate a unique offerId");
}

/**
 * Resolves an untrusted offer ID (for example `?offer=` or `/out/c/{id}/`).
 * The format is validated before any query, and only active coupons resolve.
 */
export async function findActiveCouponByOfferId(db: Db, offerId: unknown, now = new Date()): Promise<CouponDoc | null> {
  if (!isValidPublicId(offerId)) return null;
  return col(db, "coupons").findOne({ offerId, ...activeCouponFilter(now) });
}

/** Store page listing: active coupons only, bounded. Expired coupons never appear here. */
export async function listActiveCouponsForStore(db: Db, storeId: ObjectId, opts: { limit?: number; now?: Date } = {}): Promise<Omit<CouponDoc, "code" | "codeNormalized">[]> {
  const now = opts.now ?? new Date();
  return col(db, "coupons")
    .find<Omit<CouponDoc, "code" | "codeNormalized">>(
      { storeId, ...activeCouponFilter(now) },
      // Codes are excluded from listings. They are revealed only for one validated offer.
      { projection: { code: 0, codeNormalized: 0 } },
    )
    .sort({ featured: -1, staffPick: -1, "verification.lastSuccessAt": -1, createdAt: -1 })
    .limit(clampLimit(opts.limit, 50, 100))
    .toArray();
}

/** A store-page listing row: every display field, a derived `hasCode` flag, and never the code itself. */
export type StoreOfferRow = Omit<CouponDoc, "code" | "codeNormalized" | "affiliateLinkId" | "destinationUrl" | "source" | "submissionId" | "createdBy"> & {
  hasCode: boolean;
};

const STORE_OFFER_PROJECTION = {
  offerId: 1,
  storeId: 1,
  offerType: 1,
  title: 1,
  description: 1,
  discount: 1,
  minSpend: 1,
  restrictions: 1,
  eligibility: 1,
  products: 1,
  appliesTo: 1,
  stacking: 1,
  startsAt: 1,
  expiresAt: 1,
  status: 1,
  verification: 1,
  featured: 1,
  staffPick: 1,
  createdAt: 1,
  updatedAt: 1,
  // Derived inside the database, so the code never leaves it in a listing (D-025).
  hasCode: { $eq: [{ $type: "$codeNormalized" }, "string"] },
} as const;

/** Store page (Phase 4): the store's active offers, codes excluded, bounded. Uses the `store_active` index. */
export async function listActiveOffersForStore(db: Db, storeId: ObjectId, opts: { limit?: number; now?: Date } = {}): Promise<StoreOfferRow[]> {
  const now = opts.now ?? new Date();
  return col(db, "coupons")
    .find<StoreOfferRow>({ storeId, ...activeCouponFilter(now) }, { projection: STORE_OFFER_PROJECTION, hint: "store_active" })
    .sort({ createdAt: -1 })
    .limit(clampLimit(opts.limit, 100, 200))
    .toArray();
}

/**
 * Published offers of the store that expired within the last `days`, newest
 * first, codes excluded. Shown only in a separate, clearly labelled section (§10).
 */
export async function listRecentlyExpiredOffersForStore(
  db: Db,
  storeId: ObjectId,
  opts: { days?: number; limit?: number; now?: Date } = {},
): Promise<StoreOfferRow[]> {
  const now = opts.now ?? new Date();
  const days = Math.min(Math.max(Math.trunc(opts.days ?? 60), 1), 365);
  return col(db, "coupons")
    .find<StoreOfferRow>(
      { storeId, status: "published", expiresAt: { $lte: now, $gt: new Date(now.getTime() - days * 86_400_000) } },
      { projection: STORE_OFFER_PROJECTION, hint: "store_active" },
    )
    .sort({ expiresAt: -1 })
    .limit(clampLimit(opts.limit, 5, 20))
    .toArray();
}

/**
 * The one coupon a reveal (`?offer=`) may show, WITH its code: format-checked,
 * active, and belonging to this store. An offer ID from another store's page
 * never resolves.
 */
export async function findRevealableOffer(db: Db, storeId: ObjectId, offerId: unknown, now = new Date()): Promise<CouponDoc | null> {
  const coupon = await findActiveCouponByOfferId(db, offerId, now);
  return coupon && coupon.storeId.equals(storeId) ? coupon : null;
}
