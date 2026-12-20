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
