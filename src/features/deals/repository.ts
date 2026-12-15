import "server-only";
import { ObjectId, type Db, type Filter } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDuplicateKeyError } from "@/lib/db/model-helpers";
import { generatePublicId } from "@/lib/ids";
import { computeDiscountPercent, dealDocSchema, type DealDoc } from "@/features/deals/model";

export type NewDeal = Omit<DealDoc, "_id" | "publicId" | "discountPercent" | "createdAt" | "updatedAt" | "featured"> &
  Partial<Pick<DealDoc, "featured">>;

/** Published, started and not expired, at `now`. */
export function activeDealFilter(now: Date): Filter<DealDoc> {
  return {
    status: "published",
    $and: [
      { $or: [{ startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
      { $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] },
    ],
  };
}

/**
 * Creates a deal. The discount percentage is ALWAYS computed from the two
 * prices (never accepted from callers), so a deal cannot claim a discount its
 * prices do not support (§17). Callers enforce authorization.
 */
export async function createDeal(db: Db, input: NewDeal, now = new Date()): Promise<DealDoc> {
  const discountPercent = computeDiscountPercent(input.price?.originalMinor, input.price?.saleMinor);
  for (let attempt = 0; attempt < 3; attempt++) {
    const doc = dealDocSchema.parse({
      ...input,
      _id: new ObjectId(),
      publicId: generatePublicId(),
      ...(discountPercent !== undefined ? { discountPercent } : {}),
      featured: input.featured ?? false,
      createdAt: now,
      updatedAt: now,
    });
    try {
      await col(db, "deals").insertOne(doc);
      return doc;
    } catch (err) {
      const keyPattern = (err as { keyPattern?: Record<string, unknown> }).keyPattern;
      if (!isDuplicateKeyError(err) || !keyPattern?.publicId) throw err;
    }
  }
  throw new Error("Could not allocate a unique deal publicId");
}
