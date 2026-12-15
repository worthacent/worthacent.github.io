import "server-only";
import { ObjectId, type Db, type Filter } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDuplicateKeyError } from "@/lib/db/model-helpers";
import {
  couponVerificationDocSchema,
  couponVoteDocSchema,
  type CouponVerificationDoc,
  type CouponVoteDoc,
} from "@/features/verification/model";
import { summarizeVerification, type StoredSummary } from "@/features/verification/rules";
import { recomputeStoreStats } from "@/features/stores/stats";

/** Records that count as verification (see rules.ts). */
const TRUSTED_FILTER: Filter<CouponVerificationDoc> = {
  $or: [
    { source: { $in: ["admin", "merchant"] } },
    { source: "community_checkout", evidenceStatus: "accepted" },
  ],
};

export type NewVerification = Omit<CouponVerificationDoc, "_id" | "createdAt">;

/**
 * Stores a verification record and recomputes the coupon's summary.
 * Callers (admin/moderation services) must enforce authorization.
 */
export async function addVerificationRecord(db: Db, input: NewVerification, now = new Date()): Promise<{ id: ObjectId; summary: StoredSummary }> {
  const doc = couponVerificationDocSchema.parse({ ...input, _id: new ObjectId(), createdAt: now });
  await col(db, "coupon_verifications").insertOne(doc);
  const summary = await recomputeCouponVerification(db, doc.couponId);
  // Keeps the store's ordering counters current (homepage, Phase 3).
  await recomputeStoreStats(db, doc.storeId, now);
  return { id: doc._id, summary };
}

/** Recomputes coupons.verification from trusted records. Idempotent. */
export async function recomputeCouponVerification(db: Db, couponId: ObjectId): Promise<StoredSummary> {
  const [agg] = await col(db, "coupon_verifications")
    .aggregate<{ successCount: number; failureCount: number; lastSuccessAt: Date | null; lastFailureAt: Date | null }>([
      { $match: { couponId, ...TRUSTED_FILTER } },
      {
        $group: {
          _id: null,
          successCount: { $sum: { $cond: [{ $eq: ["$result", "success"] }, 1, 0] } },
          failureCount: { $sum: { $cond: [{ $eq: ["$result", "failure"] }, 1, 0] } },
          lastSuccessAt: { $max: { $cond: [{ $eq: ["$result", "success"] }, "$verifiedAt", null] } },
          lastFailureAt: { $max: { $cond: [{ $eq: ["$result", "failure"] }, "$verifiedAt", null] } },
        },
      },
    ])
    .toArray();

  const summary = summarizeVerification({
    successCount: agg?.successCount ?? 0,
    failureCount: agg?.failureCount ?? 0,
    lastSuccessAt: agg?.lastSuccessAt ?? undefined,
    lastFailureAt: agg?.lastFailureAt ?? undefined,
  });
  await col(db, "coupons").updateOne({ _id: couponId }, { $set: { verification: summary, updatedAt: new Date() } });
  return summary;
}

export type VoteOutcome = "created" | "changed" | "unchanged";

/**
 * Records a "Did this code work?" vote. One vote per voter per coupon: a repeat
 * vote updates the existing one, enforced by the unique (couponId, voterKey)
 * index. Votes never modify the coupon document.
 * Callers must rate-limit before calling (lib/security/rate-limit.ts).
 */
export async function recordCouponVote(
  db: Db,
  input: { couponId: ObjectId; voterKey: string; vote: CouponVoteDoc["vote"] },
  now = new Date(),
): Promise<VoteOutcome> {
  // Validate before writing (rejects malformed voter keys and vote values).
  couponVoteDocSchema.parse({ ...input, _id: new ObjectId(), flagged: false, createdAt: now, updatedAt: now });
  const votes = col(db, "coupon_votes");

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const existing = await votes.findOne({ couponId: input.couponId, voterKey: input.voterKey }, { projection: { vote: 1 } });
      if (existing?.vote === input.vote) return "unchanged";
      const res = await votes.updateOne(
        { couponId: input.couponId, voterKey: input.voterKey },
        { $set: { vote: input.vote, updatedAt: now }, $setOnInsert: { flagged: false, createdAt: now } },
        { upsert: true },
      );
      return res.upsertedCount === 1 ? "created" : "changed";
    } catch (err) {
      // Two concurrent first votes from the same voter: the loser retries as an update.
      if (!isDuplicateKeyError(err) || attempt === 1) throw err;
    }
  }
  return "unchanged";
}

/** Eligible (unflagged) vote counts for display: "N said it worked". */
export async function countCouponVotes(db: Db, couponId: ObjectId): Promise<{ worked: number; failed: number }> {
  const rows = await col(db, "coupon_votes")
    .aggregate<{ _id: "worked" | "failed"; n: number }>([
      { $match: { couponId, flagged: false } },
      { $group: { _id: "$vote", n: { $sum: 1 } } },
    ])
    .toArray();
  return {
    worked: rows.find((r) => r._id === "worked")?.n ?? 0,
    failed: rows.find((r) => r._id === "failed")?.n ?? 0,
  };
}

/** Distinct eligible voters whose current vote is "failed" and was cast after `since`. */
export async function countEligibleFailedVotesSince(db: Db, couponId: ObjectId, since?: Date): Promise<number> {
  return col(db, "coupon_votes").countDocuments({
    couponId,
    vote: "failed",
    flagged: false,
    ...(since ? { updatedAt: { $gt: since } } : {}),
  });
}

export type TrustedRecordRow = Pick<CouponVerificationDoc, "couponId" | "source" | "result" | "verifiedAt">;

/** The store's most recent TRUSTED verification records (history and activity, §10, §22). Uses `store_history`. */
export async function listTrustedVerificationsForStore(db: Db, storeId: ObjectId, limit = 50): Promise<TrustedRecordRow[]> {
  return col(db, "coupon_verifications")
    .find<TrustedRecordRow>(
      { storeId, ...TRUSTED_FILTER },
      { projection: { _id: 0, couponId: 1, source: 1, result: 1, verifiedAt: 1 }, hint: "store_history" },
    )
    .sort({ verifiedAt: -1 })
    .limit(Math.min(Math.max(Math.trunc(limit), 1), 200))
    .toArray();
}

/** Eligible (unflagged) vote counts for several coupons in one query. Missing coupons have no votes. */
export async function countVotesForCoupons(db: Db, couponIds: ObjectId[]): Promise<Map<string, { worked: number; failed: number }>> {
  const out = new Map<string, { worked: number; failed: number }>();
  if (couponIds.length === 0) return out;
  const rows = await col(db, "coupon_votes")
    .aggregate<{ _id: { c: ObjectId; v: "worked" | "failed" }; n: number }>([
      { $match: { couponId: { $in: couponIds.slice(0, 500) }, flagged: false } },
      { $group: { _id: { c: "$couponId", v: "$vote" }, n: { $sum: 1 } } },
    ])
    .toArray();
  for (const r of rows) {
    const key = r._id.c.toHexString();
    const entry = out.get(key) ?? { worked: 0, failed: 0 };
    entry[r._id.v] = r.n;
    out.set(key, entry);
  }
  return out;
}
