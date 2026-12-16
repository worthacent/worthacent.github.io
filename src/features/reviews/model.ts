import "server-only";
import { z } from "zod";
import { dateSchema, objectIdSchema, userRefSchema } from "@/lib/db/model-helpers";

export const REVIEW_STATUSES = ["pending", "approved", "rejected", "removed"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

/** Edits a user may make to one review (each edit returns it to moderation, D-071). */
export const MAX_REVIEW_EDITS = 10;

/**
 * Merchant reviews. Only "approved" reviews are public and count toward
 * ratings (§19). One review per user per store (unique index, D-071).
 * `authorName` is the reviewer's display name, kept in step when they rename.
 * Reviewers are never described as verified purchasers.
 */
export const reviewDocSchema = z
  .object({
    _id: objectIdSchema,
    storeId: objectIdSchema,
    userId: userRefSchema,
    authorName: z.string().min(1).max(60).optional(),
    rating: z.number().int().min(1).max(5),
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().min(1).max(5000),
    status: z.enum(REVIEW_STATUSES),
    evidenceMediaId: objectIdSchema.optional(),
    helpfulUp: z.number().int().min(0).optional(),
    helpfulDown: z.number().int().min(0).optional(),
    reportCount: z.number().int().min(0),
    editCount: z.number().int().min(0).max(MAX_REVIEW_EDITS).optional(),
    moderatedBy: userRefSchema.optional(),
    moderatedAt: dateSchema.optional(),
    /** Reason shown to the reviewer when a review is rejected (required on rejection). */
    moderationNotes: z.string().max(2000).optional(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict();

export type ReviewDoc = z.infer<typeof reviewDocSchema>;
