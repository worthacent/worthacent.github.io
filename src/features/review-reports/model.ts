import "server-only";
import { z } from "zod";
import { dateSchema, objectIdSchema } from "@/lib/db/model-helpers";
import { REVIEW_REPORT_NOTE_MAX, REVIEW_REPORT_REASONS } from "./limits";

export { REVIEW_REPORT_NOTE_MAX, REVIEW_REPORT_REASONS, REVIEW_REPORT_REASON_LABELS, type ReviewReportReason } from "./limits";

/**
 * Member reports about a published review (PHASE_8_PLAN row 5, §19, §23,
 * D-079). One report per member per review (unique index). A report never
 * hides a review by itself: staff read it and decide. Reporters are members,
 * so no IP address or device identifier is involved.
 */
export const REVIEW_REPORT_STATUSES = ["open", "dismissed", "actioned"] as const;
export type ReviewReportStatus = (typeof REVIEW_REPORT_STATUSES)[number];

export const reviewReportDocSchema = z
  .object({
    _id: objectIdSchema,
    reviewId: objectIdSchema,
    storeId: objectIdSchema,
    reporterId: objectIdSchema,
    reason: z.enum(REVIEW_REPORT_REASONS),
    note: z.string().trim().max(REVIEW_REPORT_NOTE_MAX).optional(),
    status: z.enum(REVIEW_REPORT_STATUSES),
    resolvedBy: objectIdSchema.optional(),
    resolvedAt: dateSchema.optional(),
    createdAt: dateSchema,
  })
  .strict();

export type ReviewReportDoc = z.infer<typeof reviewReportDocSchema>;
