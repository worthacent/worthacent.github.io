import "server-only";
import { ObjectId, type Db, type Filter } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDuplicateKeyError } from "@/lib/db/model-helpers";
import { generatePublicId, isValidPublicId } from "@/lib/ids";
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

export type StoreDealRow = Pick<DealDoc, "publicId" | "title" | "productName" | "description" | "price" | "discountPercent" | "expiresAt" | "createdAt">;

/** Store page: the store's published, active deals, newest first (index `store_latest`). Codes do not exist on deals. */
export async function listActiveDealsForStore(db: Db, storeId: ObjectId, opts: { limit?: number; now?: Date } = {}): Promise<StoreDealRow[]> {
  const now = opts.now ?? new Date();
  const limit = Math.min(Math.max(Math.trunc(opts.limit ?? 30), 1), 100);
  return col(db, "deals")
    .find<StoreDealRow>(
      { storeId, ...activeDealFilter(now) },
      { projection: { _id: 0, publicId: 1, title: 1, productName: 1, description: 1, price: 1, discountPercent: 1, expiresAt: 1, createdAt: 1 }, hint: "store_latest" },
    )
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
}

/** Resolves an untrusted deal ID for `/out/d/{id}/`: format-checked, active deals only. */
export async function findActiveDealByPublicId(db: Db, publicId: unknown, now = new Date()): Promise<DealDoc | null> {
  if (!isValidPublicId(publicId)) return null;
  return col(db, "deals").findOne({ publicId, ...activeDealFilter(now) });
}
