import "server-only";
import { z } from "zod";
import { dateSchema, objectIdSchema } from "@/lib/db/model-helpers";

export const SAVED_KINDS = ["coupon", "deal", "store"] as const;
export type SavedKind = (typeof SAVED_KINDS)[number];
export const MAX_SAVED_ITEMS = 500;

/** A coupon, deal or store a signed-in user saved (one record per user and item). */
export const savedItemDocSchema = z
  .object({
    _id: objectIdSchema,
    userId: objectIdSchema,
    kind: z.enum(SAVED_KINDS),
    targetId: objectIdSchema,
    createdAt: dateSchema,
  })
  .strict();

export type SavedItemDoc = z.infer<typeof savedItemDocSchema>;
