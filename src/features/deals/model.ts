import "server-only";
import { z } from "zod";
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
    images: z
      .array(z.object({ mediaId: objectIdSchema, alt: z.string().min(1).max(200) }).strict())
      .max(10),
    price: dealPriceSchema.optional(),
    discountPercent: z.number().int().min(1).max(99).optional(),
    couponId: objectIdSchema.optional(),
    destinationUrl: destinationUrlSchema,
    affiliateLinkId: objectIdSchema.optional(),
    labels: z.array(z.string().trim().min(1).max(40)).max(20),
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
