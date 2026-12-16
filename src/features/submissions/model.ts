import "server-only";
import { z } from "zod";
import { dateSchema, objectIdSchema, userRefSchema } from "@/lib/db/model-helpers";

export const SUBMISSION_TYPES = ["coupon", "deal", "review"] as const;
export const SUBMISSION_STATUSES = ["pending", "approved", "rejected"] as const;
export type SubmissionType = (typeof SUBMISSION_TYPES)[number];
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

/**
 * The community moderation queue. Unmoderated claims live only here.
 * Approval creates the coupon or deal record and stores its id in resultId (§18).
 * `payload` is validated per type by features/submissions/schemas.ts.
 * Reviews are stored in `reviews` with their own status (D-071), so the
 * "review" type is kept only for compatibility.
 *
 * `dedupeKey` identifies the same offer (store + code, or store + link); a
 * partial unique index allows only one PENDING submission per key.
 * `moderationNotes` holds the reason, which is required when rejecting.
 */
export const submissionDocSchema = z
  .object({
    _id: objectIdSchema,
    type: z.enum(SUBMISSION_TYPES),
    submitterId: userRefSchema.optional(),
    payload: z.record(z.string(), z.unknown()),
    storeId: objectIdSchema.optional(),
    dedupeKey: z.string().min(1).max(200).optional(),
    duplicateOfId: objectIdSchema.optional(),
    spamSignals: z.record(z.string(), z.unknown()).optional(),
    status: z.enum(SUBMISSION_STATUSES),
    moderatorId: userRefSchema.optional(),
    moderatedAt: dateSchema.optional(),
    moderationNotes: z.string().max(2000).optional(),
    resultId: objectIdSchema.optional(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict();

export type SubmissionDoc = z.infer<typeof submissionDocSchema>;
