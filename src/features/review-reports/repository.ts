import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDuplicateKeyError } from "@/lib/db/model-helpers";
import { appendAuditLog } from "@/features/admin/audit-repository";
import { notifyUser } from "@/features/notifications/repository";
import { recomputeStoreRating } from "@/features/reviews/repository";
import { reviewReportDocSchema, type ReviewReportDoc, type ReviewReportReason } from "./model";

/**
 * Review reports and staff removal of published reviews (D-079).
 * - Members report a published review once; the review's `reportCount` is the
 *   number of OPEN reports, so staff can filter for reported reviews.
 * - A report never hides a review: only staff remove it, with a reason the
 *   reviewer can read. Removal is audited and the store rating is recomputed.
 */

export type ReportResult = { ok: true } | { ok: false; reason: "not_found" | "own_review" | "already_reported" };

export async function reportReview(
  db: Db,
  input: { reviewId: ObjectId; reporterId: ObjectId; reason: ReviewReportReason; note?: string },
  now = new Date(),
): Promise<ReportResult> {
  const review = await col(db, "reviews").findOne({ _id: input.reviewId, status: "approved" }, { projection: { userId: 1, storeId: 1 } });
  if (!review) return { ok: false, reason: "not_found" };
  if (String(review.userId) === input.reporterId.toHexString()) return { ok: false, reason: "own_review" };
  const doc = reviewReportDocSchema.parse({
    _id: new ObjectId(),
    reviewId: input.reviewId,
    storeId: review.storeId,
    reporterId: input.reporterId,
    reason: input.reason,
    ...(input.note ? { note: input.note } : {}),
    status: "open",
    createdAt: now,
  });
  try {
    await col(db, "review_reports").insertOne(doc);
  } catch (err) {
    if (isDuplicateKeyError(err)) return { ok: false, reason: "already_reported" };
    throw err;
  }
  await syncReportCount(db, input.reviewId);
  return { ok: true };
}

/** reportCount = open reports. Recounted rather than incremented, so it cannot drift. */
async function syncReportCount(db: Db, reviewId: ObjectId): Promise<number> {
  const open = await col(db, "review_reports").countDocuments({ reviewId, status: "open" });
  await col(db, "reviews").updateOne({ _id: reviewId }, { $set: { reportCount: open } });
  return open;
}

export async function listReportsForReview(db: Db, reviewId: ObjectId): Promise<ReviewReportDoc[]> {
  return col(db, "review_reports").find({ reviewId }).sort({ createdAt: -1 }).limit(100).toArray();
}

/** Staff decided the open reports need no action. */
export async function dismissReports(db: Db, reviewId: ObjectId, actorId: ObjectId, now = new Date()): Promise<{ dismissed: number }> {
  const r = await col(db, "review_reports").updateMany({ reviewId, status: "open" }, { $set: { status: "dismissed", resolvedBy: actorId, resolvedAt: now } });
  await syncReportCount(db, reviewId);
  if (r.modifiedCount > 0) {
    await appendAuditLog(
      db,
      { actorId, action: "review.reports_dismiss", entity: "reviews", entityId: reviewId.toHexString(), after: { dismissed: r.modifiedCount } },
      now,
    );
  }
  return { dismissed: r.modifiedCount };
}

export type RemoveResult = { ok: true; storeId: ObjectId } | { ok: false; reason: "not_found" | "not_approved" | "own_content" };

/**
 * Removes a published review that breaks the review policy. Conditional on
 * status "approved", so it cannot run twice. Open reports become "actioned".
 */
export async function removeReview(db: Db, reviewId: ObjectId, actorId: ObjectId, reason: string, now = new Date()): Promise<RemoveResult> {
  const review = await col(db, "reviews").findOne({ _id: reviewId });
  if (!review) return { ok: false, reason: "not_found" };
  if (String(review.userId) === actorId.toHexString()) return { ok: false, reason: "own_content" };
  const updated = await col(db, "reviews").findOneAndUpdate(
    { _id: reviewId, status: "approved" },
    { $set: { status: "removed", moderatedBy: actorId, moderatedAt: now, moderationNotes: reason, updatedAt: now } },
    { returnDocument: "after" },
  );
  if (!updated) return { ok: false, reason: "not_approved" };
  const actioned = await col(db, "review_reports").updateMany({ reviewId, status: "open" }, { $set: { status: "actioned", resolvedBy: actorId, resolvedAt: now } });
  await syncReportCount(db, reviewId);
  await appendAuditLog(
    db,
    {
      actorId,
      action: "review.remove",
      entity: "reviews",
      entityId: reviewId.toHexString(),
      before: { status: "approved" },
      after: { status: "removed", reason, ...(actioned.modifiedCount ? { reportsActioned: actioned.modifiedCount } : {}) },
    },
    now,
  );
  const store = await col(db, "stores").findOne({ _id: review.storeId }, { projection: { name: 1 } });
  if (review.userId instanceof ObjectId) {
    await notifyUser(
      db,
      {
        userId: review.userId,
        // The notification types are fixed by the validator; a removal is shown as "not published".
        type: "review_rejected",
        title: `Your review of ${store?.name ?? "a store"} was removed`,
        body: reason,
        href: "/account/reviews/",
      },
      now,
    );
  }
  await recomputeStoreRating(db, review.storeId, now);
  return { ok: true, storeId: review.storeId };
}
