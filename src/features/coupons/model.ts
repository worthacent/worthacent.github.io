import "server-only";
import { z } from "zod";
import { AUDIENCES, isOccasionSlug, MAX_OCCASIONS } from "@/features/occasions/model";
import {
  currencySchema,
  dateSchema,
  destinationUrlSchema,
  moneySchema,
  objectIdSchema,
  publicIdSchema,
  publicationStatusSchema,
  userRefSchema,
} from "@/lib/db/model-helpers";

export const OFFER_TYPES = [
  "percent",
  "fixed",
  "free_shipping",
  "bogo",
  "free_gift",
  "starting_price",
  "sale",
  "other",
] as const;

/**
 * Stored verification states. "Expired" is derived from expiresAt and
 * "stale" from the configurable staleness window at read time (§22). Neither
 * is stored, so neither can drift.
 */
export const STORED_VERIFICATION_STATUSES = ["unverified", "verified", "failed"] as const;
export const COUPON_SOURCES = ["admin", "submission", "merchant", "import"] as const;
export const APPLIES_TO = ["storewide", "specific", "unknown"] as const;
export const STACKING = ["allowed", "not_allowed", "unknown"] as const;

export const discountSchema = z.discriminatedUnion("unit", [
  z.object({ unit: z.literal("percent"), value: z.number().gt(0).max(100) }).strict(),
  z.object({ unit: z.literal("amount"), amountMinor: z.number().int().gt(0), currency: currencySchema }).strict(),
]);

/**
 * Summary computed from coupon_verifications by
 * features/verification/repository.ts recomputeCouponVerification().
 * Community votes never write to this object.
 */
export const couponVerificationSummarySchema = z
  .object({
    status: z.enum(STORED_VERIFICATION_STATUSES),
    successCount: z.number().int().min(0),
    failureCount: z.number().int().min(0),
    lastVerifiedAt: dateSchema.optional(),
    lastSuccessAt: dateSchema.optional(),
    lastFailureAt: dateSchema.optional(),
  })
  .strict();

export const UNVERIFIED_SUMMARY: z.infer<typeof couponVerificationSummarySchema> = {
  status: "unverified",
  successCount: 0,
  failureCount: 0,
};

export const couponDocSchema = z
  .object({
    _id: objectIdSchema,
    offerId: publicIdSchema,
    storeId: objectIdSchema,
    code: z.string().trim().min(1).max(64).optional(),
    codeNormalized: z.string().min(1).max(64).optional(),
    offerType: z.enum(OFFER_TYPES),
    title: z.string().trim().min(1).max(100),
    description: z.string().max(2000).optional(),
    discount: discountSchema.optional(),
    minSpend: moneySchema.optional(),
    restrictions: z.string().max(2000).optional(),
    eligibility: z.string().max(1000).optional(),
    /** Staff-set links to holiday pages and special discount pages (D-068). */
    occasions: z.array(z.string().refine(isOccasionSlug, "unknown occasion")).max(MAX_OCCASIONS).optional(),
    audiences: z.array(z.enum(AUDIENCES)).max(AUDIENCES.length).optional(),
    products: z.string().max(1000).optional(),
    appliesTo: z.enum(APPLIES_TO),
    stacking: z.enum(STACKING),
    affiliateLinkId: objectIdSchema.optional(),
    destinationUrl: destinationUrlSchema.optional(),
    startsAt: dateSchema.optional(),
    expiresAt: dateSchema.optional(),
    status: publicationStatusSchema,
    verification: couponVerificationSummarySchema,
    featured: z.boolean(),
    staffPick: z.boolean(),
    source: z.enum(COUPON_SOURCES),
    submissionId: objectIdSchema.optional(),
    createdBy: userRefSchema.optional(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict()
  .refine((c) => (c.code === undefined) === (c.codeNormalized === undefined), {
    message: "code and codeNormalized must be set together",
    path: ["codeNormalized"],
  })
  .refine((c) => !c.startsAt || !c.expiresAt || c.startsAt < c.expiresAt, {
    message: "startsAt must be before expiresAt",
    path: ["expiresAt"],
  });

export type CouponDoc = z.infer<typeof couponDocSchema>;
