/**
 * Coupon verification rules (approved 2026-12-12). Pure functions with no I/O,
 * so they are unit-tested and shared by pages, services and admin tools.
 *
 * Principles:
 * - Only *trusted* records count as verification: admin tests, merchant
 *   confirmations, and community checkout reports whose evidence a moderator
 *   accepted. Votes are never verification.
 * - Expired and stale are derived from the current time, never stored.
 */

import type { VerificationRules } from "@/features/verification/model";

const DAY_MS = 86_400_000;

export type VerificationAggregates = {
  successCount: number;
  failureCount: number;
  lastSuccessAt?: Date;
  lastFailureAt?: Date;
};

export type StoredSummary = {
  status: "unverified" | "verified" | "failed";
  successCount: number;
  failureCount: number;
  lastVerifiedAt?: Date;
  lastSuccessAt?: Date;
  lastFailureAt?: Date;
};

/**
 * Builds the stored summary from trusted-record aggregates.
 * Conflict rule: the most recent trusted record wins. On an exact tie the
 * failure wins (the conservative choice: never overstate that a code works).
 */
export function summarizeVerification(a: VerificationAggregates): StoredSummary {
  const { successCount, failureCount, lastSuccessAt, lastFailureAt } = a;
  let status: StoredSummary["status"] = "unverified";
  if (lastSuccessAt && (!lastFailureAt || lastSuccessAt > lastFailureAt)) status = "verified";
  else if (lastFailureAt) status = "failed";

  const lastVerifiedAt =
    lastSuccessAt && lastFailureAt
      ? new Date(Math.max(lastSuccessAt.getTime(), lastFailureAt.getTime()))
      : (lastSuccessAt ?? lastFailureAt);

  return {
    status,
    successCount,
    failureCount,
    ...(lastVerifiedAt ? { lastVerifiedAt } : {}),
    ...(lastSuccessAt ? { lastSuccessAt } : {}),
    ...(lastFailureAt ? { lastFailureAt } : {}),
  };
}

/** True when the last successful verification is older than the staleness window. */
export function isVerificationStale(lastSuccessAt: Date | undefined, now: Date, rules: VerificationRules): boolean {
  if (!lastSuccessAt) return true;
  return now.getTime() - lastSuccessAt.getTime() > rules.staleAfterDays * DAY_MS;
}

export type DisplayVerificationState = "verified" | "stale" | "failed" | "unverified" | "expired";

/**
 * What a coupon card may claim right now.
 * "stale" means it was verified, but not within the window. The UI shows
 * "Last verified {date}" instead of a Verified badge.
 */
export function displayVerificationState(
  summary: Pick<StoredSummary, "status" | "lastSuccessAt">,
  expiresAt: Date | undefined,
  now: Date,
  rules: VerificationRules,
): DisplayVerificationState {
  if (expiresAt && expiresAt.getTime() <= now.getTime()) return "expired";
  if (summary.status === "failed") return "failed";
  if (summary.status === "verified") {
    return isVerificationStale(summary.lastSuccessAt, now, rules) ? "stale" : "verified";
  }
  return "unverified";
}

/**
 * Success rate over eligible (trusted) records. Returns null below the
 * minimum sample size, in which case no percentage may be shown.
 * The sample size is returned so the UI always shows "4 of 5 checks".
 */
export function successRate(
  successCount: number,
  failureCount: number,
  rules: VerificationRules,
): { percent: number; successes: number; sample: number } | null {
  const sample = successCount + failureCount;
  if (sample < rules.minRecordsForSuccessRate || sample === 0) return null;
  return { percent: Math.round((successCount / sample) * 100), successes: successCount, sample };
}

/**
 * Whether a coupon belongs in the admin manual-recheck queue.
 * `eligibleFailedVotes` must count distinct, unflagged voters whose "failed"
 * vote is newer than the last trusted verification. Votes only *trigger a
 * human recheck*. They never change the coupon's status.
 */
export function needsManualRecheck(
  summary: Pick<StoredSummary, "status">,
  eligibleFailedVotes: number,
  rules: VerificationRules,
): boolean {
  return summary.status === "failed" || eligibleFailedVotes >= rules.recheckFailedVoteThreshold;
}
