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
