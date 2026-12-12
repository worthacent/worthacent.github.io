import "server-only";
import { z } from "zod";
import { dateSchema, destinationUrlSchema, objectIdSchema } from "@/lib/db/model-helpers";

/** Merchant-level (no couponId/dealId) or offer-level affiliate destinations (§12, §23). */
export const affiliateLinkDocSchema = z
  .object({
    _id: objectIdSchema,
    storeId: objectIdSchema,
    couponId: objectIdSchema.optional(),
    dealId: objectIdSchema.optional(),
    network: z.string().trim().min(1).max(60),
    url: destinationUrlSchema,
    active: z.boolean(),
    campaign: z.string().max(120).optional(),
    notes: z.string().max(1000).optional(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict()
  .refine((l) => !(l.couponId && l.dealId), { message: "link either a coupon or a deal, not both", path: ["dealId"] });

export type AffiliateLinkDoc = z.infer<typeof affiliateLinkDocSchema>;
