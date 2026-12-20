import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { activeCouponFilter } from "@/features/coupons/repository";
import type { CouponDoc } from "@/features/coupons/model";
import type { CouponVerificationDoc, VerificationRules } from "@/features/verification/model";
import { isVerificationStale, needsManualRecheck } from "@/features/verification/rules";

/**
 * Verification records admin (Phase 8D, D-080). Reads only: the
 * re-verification queue, a coupon's history, recent records.
 */

export const QUEUE_REASONS = ["failed", "reported", "stale", "never"] as const;
export type QueueReason = (typeof QUEUE_REASONS)[number];
export const QUEUE_REASON_LABELS: Record<QueueReason, string> = {
  failed: "Last check failed",
  reported: "Reported not working",
  stale: "Verification out of date",
  never: "Never verified",
};
const PRIORITY: Record<QueueReason, number> = { failed: 0, reported: 1, stale: 2, never: 3 };

export type QueueRow = {
  offerId: string;
  title: string;
  storeName: string;
  reasons: QueueReason[];
  failedVotes: number;
  lastVerifiedAt?: Date;
  expiresAt?: Date;
};

const QUEUE_SCAN_LIMIT = 2_000;

/**
 * Live coupons that need a person to check them, most urgent first. Community
 * votes only put a coupon in this queue; they never change its status.
 */
export async function verificationQueue(db: Db, rules: VerificationRules, now = new Date()): Promise<{ rows: QueueRow[]; scanned: number; truncated: boolean }> {
  const coupons = await col(db, "coupons")
    .find<Pick<CouponDoc, "_id" | "offerId" | "title" | "storeId" | "verification" | "expiresAt">>(activeCouponFilter(now), {
      projection: { offerId: 1, title: 1, storeId: 1, verification: 1, expiresAt: 1 },
    })
    .limit(QUEUE_SCAN_LIMIT + 1)
    .toArray();
  const truncated = coupons.length > QUEUE_SCAN_LIMIT;
  const scan = coupons.slice(0, QUEUE_SCAN_LIMIT);
  if (!scan.length) return { rows: [], scanned: 0, truncated: false };

  // Distinct, unflagged "failed" voters per coupon, with their vote time.
  const votes = await col(db, "coupon_votes")
    .find({ couponId: { $in: scan.map((c) => c._id) }, vote: "failed", flagged: false }, { projection: { couponId: 1, updatedAt: 1 } })
    .toArray();
  const votesByCoupon = new Map<string, Date[]>();
  for (const v of votes) {
    const k = v.couponId.toHexString();
    votesByCoupon.set(k, [...(votesByCoupon.get(k) ?? []), v.updatedAt]);
  }
  const stores = new Map(
    (await col(db, "stores").find({ _id: { $in: [...new Map(scan.map((c) => [c.storeId.toHexString(), c.storeId])).values()] } }, { projection: { name: 1 } }).toArray()).map((s) => [
      s._id.toHexString(),
      s.name,
    ]),
  );

  const rows: QueueRow[] = [];
  for (const c of scan) {
    const v = c.verification;
    const since = v.lastVerifiedAt;
    const failedVotes = (votesByCoupon.get(c._id.toHexString()) ?? []).filter((d) => !since || d > since).length;
    const reasons: QueueReason[] = [];
    if (v.status === "failed") reasons.push("failed");
    if (failedVotes >= rules.recheckFailedVoteThreshold) reasons.push("reported");
    if (v.status === "verified" && isVerificationStale(v.lastSuccessAt, now, rules)) reasons.push("stale");
    if (v.status === "unverified" && !needsManualRecheck(v, failedVotes, rules)) reasons.push("never");
    if (!reasons.length) continue;
    rows.push({
      offerId: c.offerId,
      title: c.title,
      storeName: stores.get(c.storeId.toHexString()) ?? "Unknown store",
      reasons,
      failedVotes,
      ...(v.lastVerifiedAt ? { lastVerifiedAt: v.lastVerifiedAt } : {}),
      ...(c.expiresAt ? { expiresAt: c.expiresAt } : {}),
    });
  }
  rows.sort(
    (a, b) =>
      Math.min(...a.reasons.map((r) => PRIORITY[r])) - Math.min(...b.reasons.map((r) => PRIORITY[r])) ||
      b.failedVotes - a.failedVotes ||
      (a.lastVerifiedAt?.getTime() ?? 0) - (b.lastVerifiedAt?.getTime() ?? 0) ||
      a.title.localeCompare(b.title),
  );
  return { rows, scanned: scan.length, truncated };
}

export type HistoryRow = Pick<CouponVerificationDoc, "_id" | "source" | "result" | "verifiedAt" | "details" | "evidenceStatus" | "createdAt"> & { actorName?: string };

/** A coupon's verification records, newest first, with the staff member's name. */
export async function verificationHistory(db: Db, couponId: ObjectId, limit = 100): Promise<HistoryRow[]> {
  const rows = await col(db, "coupon_verifications")
    .find({ couponId }, { projection: { couponId: 0, storeId: 0, evidenceMediaId: 0 }, sort: { verifiedAt: -1, _id: -1 }, hint: "coupon_history" })
    .limit(limit)
    .toArray();
  return withActorNames(db, rows);
}

export type RecentRow = HistoryRow & { offerId?: string; couponTitle?: string };

/** The most recent records across all coupons. */
export async function recentVerifications(db: Db, limit = 20): Promise<RecentRow[]> {
  const rows = await col(db, "coupon_verifications")
    .find({}, { projection: { storeId: 0, evidenceMediaId: 0 }, sort: { verifiedAt: -1, _id: -1 }, hint: "live_feed" })
    .limit(limit)
    .toArray();
  const coupons = new Map(
    (await col(db, "coupons").find({ _id: { $in: rows.map((r) => r.couponId) } }, { projection: { offerId: 1, title: 1 } }).toArray()).map((c) => [c._id.toHexString(), c]),
  );
  const named = await withActorNames(db, rows);
  return named.map((r, i) => {
    const c = coupons.get(rows[i]!.couponId.toHexString());
    return { ...r, ...(c ? { offerId: c.offerId, couponTitle: c.title } : {}) };
  });
}

async function withActorNames<T extends { actorId?: CouponVerificationDoc["actorId"] }>(db: Db, rows: T[]): Promise<(Omit<T, "actorId"> & { actorName?: string })[]> {
  // Staff records store the user's ObjectId (older string references have no name to show).
  const ids = [...new Map(rows.map((r) => r.actorId).filter((a): a is ObjectId => a instanceof ObjectId).map((a) => [a.toHexString(), a])).values()];
  const users = ids.length ? await col(db, "users").find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray() : [];
  const names = new Map(users.map((u) => [u._id.toHexString(), u.name]));
  return rows.map(({ actorId, ...rest }) => {
    const name = actorId instanceof ObjectId ? names.get(actorId.toHexString()) : undefined;
    return { ...rest, ...(name ? { actorName: name } : {}) };
  });
}
