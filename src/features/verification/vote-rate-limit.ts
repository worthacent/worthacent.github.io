import "server-only";
import type { Db } from "mongodb";
import { hmacIdentifier } from "@/lib/security/hashing";
import { hitRateLimits, type RateLimitRule } from "@/lib/security/rate-limit";

/**
 * Guest "Did this code work?" vote rate limiting (approved 2026-12-12, D-023).
 *
 * Two independent identities are limited, and both must pass:
 * 1. Anonymous session (random cookie ID, HMAC-hashed): the primary per-visitor limit.
 * 2. Client IP (only when TRUSTED_PROXY_HOPS ≥ 1). HMAC-hashed with a
 *    per-UTC-day purpose string, so keys cannot be linked across days. This
 *    stops one machine from bypassing limit 1 by clearing cookies. Limits are
 *    looser because many people can share one IP (offices, mobile carriers).
 *
 * IP-derived keys exist ONLY in `rate_limits`, expire within 24 hours, and are
 * never used for analytics, advertising or profiling. Duplicate votes on the
 * same coupon are prevented separately, by the unique (couponId, voterKey) index.
 *
 * These numbers are technical defaults, not business rules. Adjust them here.
 */
export const GUEST_VOTE_LIMITS = {
  session: [
    { limit: 10, windowSeconds: 60 },
    { limit: 60, windowSeconds: 3_600 },
  ],
  ip: [
    { limit: 30, windowSeconds: 60 },
    { limit: 300, windowSeconds: 86_400 },
  ],
} as const;

export type VoteRateLimitDecision =
  | { allowed: true }
  | { allowed: false; reason: "no_identity" | "rate_limited"; retryAt?: Date };

export function guestVoteRateLimitRules(
  input: { anonymousSessionId?: string; clientIp?: string },
  now: Date,
  secret?: string,
): RateLimitRule[] {
  const rules: RateLimitRule[] = [];
  if (input.anonymousSessionId) {
    const s = hmacIdentifier("ratelimit-session", input.anonymousSessionId, secret);
    for (const w of GUEST_VOTE_LIMITS.session) rules.push({ key: `vote-s${w.windowSeconds}:${s}`, ...w });
  }
  if (input.clientIp) {
    const day = now.toISOString().slice(0, 10);
    const i = hmacIdentifier(`ratelimit-ip:${day}`, input.clientIp, secret);
    for (const w of GUEST_VOTE_LIMITS.ip) rules.push({ key: `vote-ip${w.windowSeconds}:${i}`, ...w });
  }
  return rules;
}

/**
 * Call before recordCouponVote(). `clientIp` must come from
 * clientIpFromForwardedFor(), never directly from a header.
 */
export async function checkGuestVoteRateLimit(
  db: Db,
  input: { anonymousSessionId?: string; clientIp?: string },
  now = new Date(),
  secret?: string,
): Promise<VoteRateLimitDecision> {
  // Without a session there is nothing stable to limit or de-duplicate on; the
  // vote endpoint (Phase 4) issues the anonymous cookie first.
  if (!input.anonymousSessionId) return { allowed: false, reason: "no_identity" };
  const result = await hitRateLimits(db, guestVoteRateLimitRules(input, now, secret), now);
  return result.allowed ? { allowed: true } : { allowed: false, reason: "rate_limited", retryAt: result.retryAt };
}
