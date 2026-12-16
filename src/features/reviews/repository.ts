import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDuplicateKeyError } from "@/lib/db/model-helpers";
import { appendAuditLog } from "@/features/admin/audit-repository";
import { notifyUser } from "@/features/notifications/repository";
import { MAX_REVIEW_EDITS, reviewDocSchema, type ReviewDoc, type ReviewStatus } from "./model";

/**
 * Merchant reviews (§19, D-071).
 * - One review per user per store (unique index store_user_unique).
 * - New and edited reviews are "pending" and hidden until a moderator approves them.
 * - Store ratings are recomputed from APPROVED reviews only, never incremented.
 */

export type SaveReviewResult = { ok: true; reviewId: ObjectId; created: boolean } | { ok: false; reason: "edit_limit" };

export async function saveOwnReview(
  db: Db,
  input: { userId: ObjectId; authorName: string; storeId: ObjectId; rating: number; title: string; body: string },
  now = new Date(),
): Promise<SaveReviewResult> {
  const reviews = col(db, "reviews");
  const existing = await reviews.findOne({ storeId: input.storeId, userId: input.userId });
  if (existing) {
    const edits = existing.editCount ?? 0;
    if (edits >= MAX_REVIEW_EDITS) return { ok: false, reason: "edit_limit" };
    const next = reviewDocSchema.parse({
      ...existing,
      authorName: input.authorName,
      rating: input.rating,
      title: input.title,
      body: input.body,
      status: "pending",
      editCount: edits + 1,
      updatedAt: now,
      moderatedBy: undefined,
      moderatedAt: undefined,
      moderationNotes: undefined,
    });
    // Conditional on the version we read, so two concurrent edits cannot both count as one.
    const r = await reviews.replaceOne({ _id: existing._id, updatedAt: existing.updatedAt }, next);
    if (r.matchedCount === 0) return saveOwnReview(db, input, now);
    if (existing.status === "approved") await recomputeStoreRating(db, input.storeId, now);
    return { ok: true, reviewId: existing._id, created: false };
  }
  const doc = reviewDocSchema.parse({
    _id: new ObjectId(),
    storeId: input.storeId,
    userId: input.userId,
    authorName: input.authorName,
    rating: input.rating,
    title: input.title,
    body: input.body,
    status: "pending",
    reportCount: 0,
    editCount: 0,
    createdAt: now,
    updatedAt: now,
  });
  try {
    await reviews.insertOne(doc);
  } catch (err) {
    // A concurrent first submission for the same store: treat as an edit.
    if (isDuplicateKeyError(err)) return saveOwnReview(db, input, now);
    throw err;
  }
  return { ok: true, reviewId: doc._id, created: true };
}

export async function findOwnReview(db: Db, userId: ObjectId, storeId: ObjectId): Promise<ReviewDoc | null> {
  return col(db, "reviews").findOne({ storeId, userId });
}

export type OwnReviewRow = Pick<ReviewDoc, "_id" | "rating" | "title" | "body" | "status" | "moderationNotes" | "editCount" | "createdAt" | "updatedAt"> & {
  storeName: string;
  storeSlug: string;
};

export async function listOwnReviews(db: Db, userId: ObjectId, limit = 100): Promise<OwnReviewRow[]> {
  const rows = await col(db, "reviews").find({ userId }).sort({ createdAt: -1 }).limit(limit).toArray();
  const stores = await col(db, "stores")
    .find({ _id: { $in: [...new Set(rows.map((r) => r.storeId.toHexString()))].map((h) => new ObjectId(h)) } }, { projection: { name: 1, slug: 1 } })
    .toArray();
  const byId = new Map(stores.map((s) => [s._id.toHexString(), s]));
  return rows.flatMap((r) => {
    const s = byId.get(r.storeId.toHexString());
    if (!s) return [];
    return [{ _id: r._id, rating: r.rating, title: r.title, body: r.body, status: r.status, moderationNotes: r.moderationNotes, editCount: r.editCount, createdAt: r.createdAt, updatedAt: r.updatedAt, storeName: s.name, storeSlug: s.slug }];
  });
}

export type PublicReview = { id: string; authorName: string; rating: number; title: string; body: string; createdAt: Date; edited: boolean };
export type RatingSummary = { count: number; average?: number; distribution: Record<1 | 2 | 3 | 4 | 5, number> };

export const REVIEWS_PAGE_SIZE = 10;

export async function listApprovedReviews(db: Db, storeId: ObjectId, page = 1): Promise<{ reviews: PublicReview[]; total: number }> {
  const filter = { storeId, status: "approved" as const };
  const [rows, total] = await Promise.all([
    col(db, "reviews")
      .find(filter, { projection: { authorName: 1, rating: 1, title: 1, body: 1, createdAt: 1, editCount: 1 } })
      .sort({ createdAt: -1 })
      .skip((Math.max(1, page) - 1) * REVIEWS_PAGE_SIZE)
      .limit(REVIEWS_PAGE_SIZE)
      .toArray(),
    col(db, "reviews").countDocuments(filter),
  ]);
  return {
    total,
    reviews: rows.map((r) => ({
      id: r._id.toHexString(),
      authorName: r.authorName ?? "WorthACent member",
      rating: r.rating,
      title: r.title,
      body: r.body,
      createdAt: r.createdAt,
      edited: (r.editCount ?? 0) > 0,
    })),
  };
}

export async function ratingSummary(db: Db, storeId: ObjectId): Promise<RatingSummary> {
  const rows = await col(db, "reviews")
    .aggregate<{ _id: number; n: number }>([{ $match: { storeId, status: "approved" } }, { $group: { _id: "$rating", n: { $sum: 1 } } }])
    .toArray();
  const distribution: RatingSummary["distribution"] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let count = 0;
  let sum = 0;
  for (const r of rows) {
    if (r._id >= 1 && r._id <= 5) {
      distribution[r._id as 1 | 2 | 3 | 4 | 5] = r.n;
      count += r.n;
      sum += r._id * r.n;
    }
  }
  return { count, ...(count ? { average: Math.round((sum / count) * 10) / 10 } : {}), distribution };
}

/** Writes the store's rating counters from approved reviews (stores.stats.ratingCount / ratingAvg). */
export async function recomputeStoreRating(db: Db, storeId: ObjectId, now = new Date()): Promise<RatingSummary> {
  const summary = await ratingSummary(db, storeId);
  await col(db, "stores").updateOne(
    { _id: storeId },
    summary.average !== undefined
      ? { $set: { "stats.ratingCount": summary.count, "stats.ratingAvg": summary.average, updatedAt: now } }
      : { $set: { "stats.ratingCount": 0, updatedAt: now }, $unset: { "stats.ratingAvg": "" } },
  );
  return summary;
}

export type ModerationActor = { userId: ObjectId };
export type ModerateResult = { ok: true; storeId: ObjectId } | { ok: false; reason: "not_found" | "not_pending" | "own_content" };

/**
 * Approve or reject a pending review. Conditional on status "pending", so a
 * review cannot be decided twice; moderators cannot decide their own reviews.
 * Every decision is audit-logged and the reviewer is notified.
 */
export async function moderateReview(
  db: Db,
  reviewId: ObjectId,
  actor: ModerationActor,
  decision: { decision: "approve"; reason?: string } | { decision: "reject"; reason: string },
  now = new Date(),
): Promise<ModerateResult> {
  const review = await col(db, "reviews").findOne({ _id: reviewId });
  if (!review) return { ok: false, reason: "not_found" };
  if (String(review.userId) === actor.userId.toHexString()) return { ok: false, reason: "own_content" };
  const status: ReviewStatus = decision.decision === "approve" ? "approved" : "rejected";
  const updated = await col(db, "reviews").findOneAndUpdate(
    { _id: reviewId, status: "pending", updatedAt: review.updatedAt },
    {
      $set: {
        status,
        moderatedBy: actor.userId,
        moderatedAt: now,
        updatedAt: now,
        ...(decision.decision === "reject" ? { moderationNotes: decision.reason } : {}),
      },
      ...(decision.decision === "approve" ? { $unset: { moderationNotes: "" } } : {}),
    },
    { returnDocument: "after" },
  );
  if (!updated) return { ok: false, reason: "not_pending" };
  await appendAuditLog(
    db,
    {
      actorId: actor.userId,
      action: `review.${status === "approved" ? "approve" : "reject"}`,
      entity: "reviews",
      entityId: reviewId.toHexString(),
      before: { status: "pending" },
      after: { status, ...(decision.decision === "reject" ? { reason: decision.reason } : {}) },
    },
    now,
  );
  const store = await col(db, "stores").findOne({ _id: review.storeId }, { projection: { name: 1 } });
  if (review.userId instanceof ObjectId) {
    await notifyUser(
      db,
      {
        userId: review.userId,
        type: status === "approved" ? "review_approved" : "review_rejected",
        title: status === "approved" ? `Your review of ${store?.name ?? "a store"} is published` : `Your review of ${store?.name ?? "a store"} was not published`,
        ...(decision.decision === "reject" ? { body: decision.reason } : {}),
        href: "/account/reviews/",
      },
      now,
    );
  }
  await recomputeStoreRating(db, review.storeId, now);
  return { ok: true, storeId: review.storeId };
}
