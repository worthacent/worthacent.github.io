import "server-only";
import type { Db, ObjectId } from "mongodb";
import { col } from "@/lib/db/collections";
import { activeCouponFilter } from "@/features/coupons/repository";
import { activeDealFilter } from "@/features/deals/repository";
import { getVerificationRules } from "@/features/settings/repository";
import type { StoreDoc } from "@/features/stores/model";

const DAY_MS = 86_400_000;

/**
 * Recomputes a store's denormalized counters from source records (never
 * incremented blindly). Used for ORDERING candidates (indexes `verified_ranking`,
 * `category_listing`). Numbers SHOWN on the homepage are computed live at query
 * time (features/home/queries.ts), because "active" and "verified" change with
 * time even when no record is written.
 * Called after imports and verification writes; `npm run data:recompute-stats`
 * repairs every store.
 */
export async function recomputeStoreStats(db: Db, storeId: ObjectId, now = new Date()): Promise<StoreDoc["stats"]> {
  const rules = await getVerificationRules(db);
  const freshSince = new Date(now.getTime() - rules.staleAfterDays * DAY_MS);
  const [coupons] = await col(db, "coupons")
    .aggregate<{ active: number; verified: number; lastVerifiedAt: Date | null }>([
      { $match: { storeId, ...activeCouponFilter(now) } },
      {
        $group: {
          _id: null,
          active: { $sum: 1 },
          verified: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$verification.status", "verified"] }, { $gte: ["$verification.lastSuccessAt", freshSince] }] },
                1,
                0,
              ],
            },
          },
          lastVerifiedAt: { $max: "$verification.lastSuccessAt" },
        },
      },
    ])
    .toArray();
  const activeDeals = await col(db, "deals").countDocuments({ storeId, ...activeDealFilter(now) });
  const existing = await col(db, "stores").findOne({ _id: storeId }, { projection: { stats: 1 } });
  if (!existing) throw new Error("Store not found");

  const stats: StoreDoc["stats"] = {
    activeCoupons: coupons?.active ?? 0,
    verifiedCoupons: coupons?.verified ?? 0,
    activeDeals,
    // Ratings belong to Phase 7 reviews and are left untouched here.
    ratingCount: existing.stats.ratingCount,
    ...(existing.stats.ratingAvg !== undefined ? { ratingAvg: existing.stats.ratingAvg } : {}),
    ...(coupons?.lastVerifiedAt ? { lastVerifiedAt: coupons.lastVerifiedAt } : {}),
    computedAt: now,
  };
  await col(db, "stores").updateOne({ _id: storeId }, { $set: { stats, updatedAt: now } });
  return stats;
}
