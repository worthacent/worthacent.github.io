import "server-only";
import { z } from "zod";
import { AUDIENCES, isOccasionSlug, MAX_OCCASIONS } from "@/features/occasions/model";
import {
  currencySchema,
  dateSchema,
  destinationUrlSchema,
  objectIdSchema,
  publicIdSchema,
  publicationStatusSchema,
  slugSchema,
  userRefSchema,
} from "@/lib/db/model-helpers";
import { isApprovedImageUrl } from "@/config/images";

/**
 * Discount percentage, only when both prices are known and the sale price is
 * lower. It is floored, so the discount is never overstated (§17: do not invent
 * discount information).
 */
export function computeDiscountPercent(originalMinor?: number, saleMinor?: number): number | undefined {
  if (originalMinor === undefined || saleMinor === undefined) return undefined;
  if (!Number.isInteger(originalMinor) || !Number.isInteger(saleMinor)) return undefined;
  if (originalMinor <= 0 || saleMinor < 0 || saleMinor >= originalMinor) return undefined;
  return Math.floor(((originalMinor - saleMinor) / originalMinor) * 100);
}

/**
 * A deal image: a stored media item (O-7, later) OR an https URL on an
 * owner-approved host (P3-6, config/images.ts). Exactly one of the two. Alt text
 * is required and describes the product.
 */
export const dealImageSchema = z
  .object({
    mediaId: objectIdSchema.optional(),
    url: destinationUrlSchema.refine((u) => isApprovedImageUrl(u), "image host is not on the approved image host list").optional(),
    alt: z.string().trim().min(1).max(200),
  })
  .strict()
  .refine((i) => (i.mediaId === undefined) !== (i.url === undefined), { message: "set exactly one of mediaId or url" });

export const dealPriceSchema = z
  .object({
    originalMinor: z.number().int().min(0).optional(),
    saleMinor: z.number().int().min(0).optional(),
    currency: currencySchema,
  })
  .strict();

export const dealDocSchema = z
  .object({
    _id: objectIdSchema,
    publicId: publicIdSchema,
    slug: slugSchema,
    storeId: objectIdSchema,
    categoryIds: z.array(objectIdSchema).max(10),
    productName: z.string().trim().min(1).max(200),
    title: z.string().trim().min(1).max(150),
    description: z.string().max(5000).optional(),
    reasons: z.string().max(2000).optional(),
    images: z.array(dealImageSchema).max(10),
    price: dealPriceSchema.optional(),
    discountPercent: z.number().int().min(1).max(99).optional(),
    couponId: objectIdSchema.optional(),
    destinationUrl: destinationUrlSchema,
    affiliateLinkId: objectIdSchema.optional(),
    labels: z.array(z.string().trim().min(1).max(40)).max(20),
    /** Staff-set links to holiday pages and special discount pages (D-068). */
    occasions: z.array(z.string().refine(isOccasionSlug, "unknown occasion")).max(MAX_OCCASIONS).optional(),
    audiences: z.array(z.enum(AUDIENCES)).max(AUDIENCES.length).optional(),
    startsAt: dateSchema.optional(),
    expiresAt: dateSchema.optional(),
    status: publicationStatusSchema,
    featured: z.boolean(),
    submissionId: objectIdSchema.optional(),
    createdBy: userRefSchema.optional(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict()
  .refine(
    (d) => d.discountPercent === computeDiscountPercent(d.price?.originalMinor, d.price?.saleMinor),
    { message: "discountPercent must equal the value computed from the prices (or be absent)", path: ["discountPercent"] },
  );

export type DealDoc = z.infer<typeof dealDocSchema>;
