import "server-only";
import { z } from "zod";
import { dateSchema, objectIdSchema, userRefSchema } from "@/lib/db/model-helpers";

export const REVIEW_STATUSES = ["pending", "approved", "rejected", "removed"] as const;

/** Merchant reviews. Only "approved" reviews count toward ratings (§19). */
export const reviewDocSchema = z
  .object({
    _id: objectIdSchema,
    storeId: objectIdSchema,
    userId: userRefSchema,
    rating: z.number().int().min(1).max(5),
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().min(1).max(5000),
    status: z.enum(REVIEW_STATUSES),
    evidenceMediaId: objectIdSchema.optional(),
    helpfulUp: z.number().int().min(0).optional(),
    helpfulDown: z.number().int().min(0).optional(),
    reportCount: z.number().int().min(0),
    moderatedBy: userRefSchema.optional(),
    moderatedAt: dateSchema.optional(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict();

export type ReviewDoc = z.infer<typeof reviewDocSchema>;
