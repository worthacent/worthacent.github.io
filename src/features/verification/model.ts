import "server-only";
import { z } from "zod";
import { dateSchema, objectIdSchema, userRefSchema } from "@/lib/db/model-helpers";

/**
 * Verification sources. "automated" (cart testing) is intentionally absent.
 * It will be added only if automated testing is approved and actually built (§34).
 */
export const VERIFICATION_SOURCES = ["admin", "merchant", "community_checkout"] as const;
export const VERIFICATION_RESULTS = ["success", "failure"] as const;
export const EVIDENCE_STATUSES = ["none", "pending", "accepted", "rejected"] as const;

/** A confirmed checkout test or merchant confirmation. Never created from votes. */
export const couponVerificationDocSchema = z
  .object({
    _id: objectIdSchema,
    couponId: objectIdSchema,
    storeId: objectIdSchema,
    source: z.enum(VERIFICATION_SOURCES),
    result: z.enum(VERIFICATION_RESULTS),
    evidenceMediaId: objectIdSchema.optional(),
    evidenceStatus: z.enum(EVIDENCE_STATUSES),
    actorId: userRefSchema.optional(),
    verifiedAt: dateSchema,
    details: z.string().max(2000).optional(),
    createdAt: dateSchema,
  })
  .strict();

export type CouponVerificationDoc = z.infer<typeof couponVerificationDocSchema>;

export const VOTE_VALUES = ["worked", "failed"] as const;
export const VOTER_KEY_PATTERN = /^(?:u:[A-Za-z0-9_-]{1,64}|a:[A-Za-z0-9_-]{43})$/;

/**
 * "Did this code work?" community feedback. A separate metric from verification,
 * clicks and redemptions. One document per (coupon, voter): a repeat vote
 * updates the existing document instead of adding another.
 */
export const couponVoteDocSchema = z
  .object({
    _id: objectIdSchema,
    couponId: objectIdSchema,
    voterKey: z.string().regex(VOTER_KEY_PATTERN),
    vote: z.enum(VOTE_VALUES),
    /** Set by moderation/spam checks; flagged votes are not eligible. */
    flagged: z.boolean(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict();

export type CouponVoteDoc = z.infer<typeof couponVoteDocSchema>;

/** Admin-editable thresholds (approved initial values, 2026-12-12). Stored in `settings`. */
export const verificationRulesSchema = z
  .object({
    staleAfterDays: z.number().int().min(1).max(365),
    recheckFailedVoteThreshold: z.number().int().min(1).max(1000),
    minRecordsForSuccessRate: z.number().int().min(1).max(1000),
  })
  .strict();

export type VerificationRules = z.infer<typeof verificationRulesSchema>;

export const DEFAULT_VERIFICATION_RULES: VerificationRules = {
  staleAfterDays: 30,
  recheckFailedVoteThreshold: 3,
  minRecordsForSuccessRate: 5,
};
