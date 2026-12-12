import "server-only";
import { z } from "zod";
import { dateSchema, objectIdSchema, userRefSchema } from "@/lib/db/model-helpers";

export const SUBMISSION_TYPES = ["coupon", "deal", "review"] as const;
export const SUBMISSION_STATUSES = ["pending", "approved", "rejected"] as const;

/**
 * The community moderation queue. Unmoderated claims live only here.
 * Approval creates the coupon/deal/review record and stores its id in resultId (§18).
 * `payload` is validated per type by the submission forms' schemas (Phase 7).
 */
export const submissionDocSchema = z
  .object({
    _id: objectIdSchema,
    type: z.enum(SUBMISSION_TYPES),
    submitterId: userRefSchema.optional(),
    payload: z.record(z.string(), z.unknown()),
    storeId: objectIdSchema.optional(),
    duplicateOfId: objectIdSchema.optional(),
    spamSignals: z.record(z.string(), z.unknown()).optional(),
    status: z.enum(SUBMISSION_STATUSES),
    moderatorId: userRefSchema.optional(),
    moderationNotes: z.string().max(2000).optional(),
    resultId: objectIdSchema.optional(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict();

export type SubmissionDoc = z.infer<typeof submissionDocSchema>;
