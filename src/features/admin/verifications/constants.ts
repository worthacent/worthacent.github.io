/**
 * Verification record form constants (Phase 8D, D-080). Browser-safe.
 * Staff record only what they did themselves or what a merchant confirmed;
 * community checkout evidence is reviewed in moderation, and automated
 * testing does not exist (§34).
 */
export const STAFF_METHODS = ["admin", "merchant"] as const;
export type StaffMethod = (typeof STAFF_METHODS)[number];

export const METHOD_LABELS: Record<"admin" | "merchant" | "community_checkout", string> = {
  admin: "Staff checkout test",
  merchant: "Merchant confirmation",
  community_checkout: "Community checkout evidence",
};
export const METHOD_HINTS: Record<StaffMethod, string> = {
  admin: "You entered the code at the store's checkout yourself.",
  merchant: "The merchant confirmed the code in writing (email or affiliate network message).",
};
export const RESULT_LABELS = { success: "Worked", failure: "Did not work" } as const;

export const VERIFICATION_NOTE_MIN = 10;
export const VERIFICATION_NOTE_MAX = 2000;

/** Why staff set a community vote aside (Phase 9, D-082). Recorded in the audit log only. */
export const VOTE_FLAG_REASONS = ["spam", "coordinated", "conflict_of_interest", "abuse_of_feedback"] as const;
export type VoteFlagReason = (typeof VOTE_FLAG_REASONS)[number];
export const VOTE_FLAG_REASON_LABELS: Record<VoteFlagReason, string> = {
  spam: "Spam or automated",
  coordinated: "Part of a coordinated burst",
  conflict_of_interest: "Cast by the merchant or a competitor",
  abuse_of_feedback: "Not about whether the code worked",
};
