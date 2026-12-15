import "server-only";
import { z } from "zod";
import {
  dateSchema,
  destinationUrlSchema,
  objectIdSchema,
  publicIdSchema,
  publicationStatusSchema,
  seoSchema,
  slugSchema,
} from "@/lib/db/model-helpers";
import { isApprovedImageUrl } from "@/config/images";

export const DIRECTORY_BUCKET_PATTERN = /^(?:[a-z]|0-9)$/;

/**
 * Counters shown on store cards, denormalized for read speed.
 * They are recomputed from source records (never incremented blindly);
 * absent values mean "no data", never zero-filled guesses.
 */
export const storeStatsSchema = z
  .object({
    activeCoupons: z.number().int().min(0),
    verifiedCoupons: z.number().int().min(0),
    activeDeals: z.number().int().min(0),
    ratingCount: z.number().int().min(0),
    ratingAvg: z.number().min(1).max(5).optional(),
    lastVerifiedAt: dateSchema.optional(),
    computedAt: dateSchema.optional(),
  })
  .strict();

export const EMPTY_STORE_STATS: z.infer<typeof storeStatsSchema> = {
  activeCoupons: 0,
  verifiedCoupons: 0,
  activeDeals: 0,
  ratingCount: 0,
};

export const storePoliciesSchema = z
  .object({
    shipping: z.string().max(2000).optional(),
    returns: z.string().max(2000).optional(),
    payment: z.string().max(2000).optional(),
    /** Set only when an editor has checked the policies against the merchant's site. */
    verifiedAt: dateSchema.optional(),
  })
  .strict();

export const storeDocSchema = z
  .object({
    _id: objectIdSchema,
    publicId: publicIdSchema,
    name: z.string().trim().min(1).max(120),
    slug: slugSchema,
    domain: z.string().min(3).max(253).optional(),
    websiteUrl: destinationUrlSchema,
    affiliateLinkId: objectIdSchema.optional(),
    logoMediaId: objectIdSchema.optional(),
    /** External logo on an owner-approved host only (P3-6, config/images.ts). */
    logoUrl: destinationUrlSchema.refine((u) => isApprovedImageUrl(u), "logo host is not on the approved image host list").optional(),
    description: z.string().max(5000).optional(),
    categoryIds: z.array(objectIdSchema).max(20),
    aliases: z.array(z.string().trim().min(1).max(120)).max(30),
    searchKeys: z.array(z.string().min(1).max(160)).max(100),
    directoryBucket: z.string().regex(DIRECTORY_BUCKET_PATTERN),
    policies: storePoliciesSchema.optional(),
    seo: seoSchema.optional(),
    status: publicationStatusSchema,
    featuredOnHome: z.boolean(),
    featuredOrder: z.number().int().min(0).max(10_000).optional(),
    stats: storeStatsSchema,
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict();

export type StoreDoc = z.infer<typeof storeDocSchema>;
