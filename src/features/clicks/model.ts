import "server-only";
import { z } from "zod";
import { dateSchema, objectIdSchema } from "@/lib/db/model-helpers";

/**
 * Outbound clicks. A click is NOT a redemption and NOT a verification (§12).
 * No IP address or user-agent is stored. `dedupeKey` is a daily HMAC of an
 * anonymous session ID (see lib/security/hashing.ts).
 * Rows expire through a TTL index after CLICK_EVENT_RETENTION_DAYS (default 90).
 */
export const CLICK_TYPES = ["coupon_reveal", "deal_out", "store_visit"] as const;
export const DESTINATION_KINDS = ["offer_affiliate", "store_affiliate", "store_url", "deal_url", "offer_url"] as const;

export const clickEventDocSchema = z
  .object({
    _id: objectIdSchema,
    type: z.enum(CLICK_TYPES),
    storeId: objectIdSchema,
    couponId: objectIdSchema.optional(),
    dealId: objectIdSchema.optional(),
    affiliateLinkId: objectIdSchema.optional(),
    destinationKind: z.enum(DESTINATION_KINDS),
    dedupeKey: z.string().regex(/^[A-Za-z0-9_-]{43}$/).optional(),
    createdAt: dateSchema,
  })
  .strict();

export type ClickEventDoc = z.infer<typeof clickEventDocSchema>;
