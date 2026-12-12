import "server-only";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { PUBLIC_ID_PATTERN } from "@/lib/ids";
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from "@/lib/text";
import { isSafeDestinationUrl } from "@/lib/security/url";
import { SUPPORTED_CURRENCIES } from "@/config/market";

/**
 * Zod building blocks for *stored documents* (the shape written to MongoDB).
 * User-input schemas (forms, query params) are defined per feature and map
 * into these. They are kept separate so client bundles never import the driver.
 */

export const objectIdSchema = z.instanceof(ObjectId, { message: "must be an ObjectId" });

/**
 * User references. The auth provider (decision O-4, Phase 7) decides whether
 * user IDs are ObjectIds or strings, so both are accepted until then.
 */
export const userRefSchema = z.union([objectIdSchema, z.string().min(1).max(64)]);

export const dateSchema = z.date();
export const publicIdSchema = z.string().regex(PUBLIC_ID_PATTERN, "must be a 12-character public ID");
export const slugSchema = z.string().max(SLUG_MAX_LENGTH).regex(SLUG_PATTERN, "must be a lowercase-hyphenated slug");
export const destinationUrlSchema = z
  .string()
  .refine(isSafeDestinationUrl, "must be a public https URL without credentials");

/** Publication lifecycle (§22). Separate from verification status. */
export const PUBLICATION_STATUSES = ["draft", "pending_review", "published", "rejected", "disabled"] as const;
export const publicationStatusSchema = z.enum(PUBLICATION_STATUSES);
export type PublicationStatus = z.infer<typeof publicationStatusSchema>;

export const currencySchema = z.enum(SUPPORTED_CURRENCIES);

/** Money in integer minor units (cents for USD). No floating point (D-012). */
export const moneySchema = z.object({
  amountMinor: z.number().int().min(0).max(1_000_000_000),
  currency: currencySchema,
});
export type Money = z.infer<typeof moneySchema>;

export const seoSchema = z
  .object({
    title: z.string().max(70).optional(),
    description: z.string().max(170).optional(),
    canonicalPath: z.string().startsWith("/").max(300).optional(),
    noindex: z.boolean().optional(),
  })
  .strict();

export const timestampsSchema = z.object({
  createdAt: dateSchema,
  updatedAt: dateSchema,
});

/** Caps caller-supplied page sizes so no query is unbounded. */
export function clampLimit(limit: number | undefined, fallback: number, max: number): number {
  if (limit === undefined || !Number.isFinite(limit)) return fallback;
  return Math.max(1, Math.min(max, Math.trunc(limit)));
}

/** MongoDB duplicate-key error (E11000). */
export function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === 11000;
}
