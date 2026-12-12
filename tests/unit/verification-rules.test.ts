import { describe, expect, it } from "vitest";
import {
  displayVerificationState,
  isVerificationStale,
  needsManualRecheck,
  successRate,
  summarizeVerification,
} from "@/features/verification/rules";
import { DEFAULT_VERIFICATION_RULES, verificationRulesSchema } from "@/features/verification/model";

const rules = DEFAULT_VERIFICATION_RULES;
const now = new Date("2026-12-12T12:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

describe("approved default thresholds", () => {
  it("are 30 days / 3 votes / 5 records and pass validation", () => {
    expect(rules).toEqual({ staleAfterDays: 30, recheckFailedVoteThreshold: 3, minRecordsForSuccessRate: 5 });
    expect(verificationRulesSchema.safeParse(rules).success).toBe(true);
  });
  it("rejects invalid admin edits", () => {
    expect(verificationRulesSchema.safeParse({ ...rules, staleAfterDays: 0 }).success).toBe(false);
    expect(verificationRulesSchema.safeParse({ ...rules, minRecordsForSuccessRate: 2.5 }).success).toBe(false);
    expect(verificationRulesSchema.safeParse({ ...rules, extra: 1 }).success).toBe(false);
  });
});

describe("summarizeVerification", () => {
  it("is unverified with no trusted records", () => {
    expect(summarizeVerification({ successCount: 0, failureCount: 0 })).toEqual({ status: "unverified", successCount: 0, failureCount: 0 });
  });
  it("most recent trusted record wins", () => {
    expect(summarizeVerification({ successCount: 3, failureCount: 1, lastSuccessAt: daysAgo(1), lastFailureAt: daysAgo(5) }).status).toBe("verified");
    expect(summarizeVerification({ successCount: 3, failureCount: 1, lastSuccessAt: daysAgo(5), lastFailureAt: daysAgo(1) }).status).toBe("failed");
  });
  it("a tie resolves to failed (conservative)", () => {
    const t = daysAgo(2);
    expect(summarizeVerification({ successCount: 1, failureCount: 1, lastSuccessAt: t, lastFailureAt: t }).status).toBe("failed");
  });
  it("lastVerifiedAt is the latest of either result", () => {
    const s = summarizeVerification({ successCount: 1, failureCount: 1, lastSuccessAt: daysAgo(3), lastFailureAt: daysAgo(9) });
    expect(s.lastVerifiedAt).toEqual(daysAgo(3));
  });
});

describe("staleness and display state", () => {
  it("is stale after 30 days, not at exactly 30", () => {
    expect(isVerificationStale(daysAgo(30), now, rules)).toBe(false);
    expect(isVerificationStale(daysAgo(31), now, rules)).toBe(true);
    expect(isVerificationStale(undefined, now, rules)).toBe(true);
  });
  it("derives display state, with expiry taking precedence", () => {
    expect(displayVerificationState({ status: "verified", lastSuccessAt: daysAgo(2) }, undefined, now, rules)).toBe("verified");
    expect(displayVerificationState({ status: "verified", lastSuccessAt: daysAgo(45) }, undefined, now, rules)).toBe("stale");
    expect(displayVerificationState({ status: "failed" }, undefined, now, rules)).toBe("failed");
    expect(displayVerificationState({ status: "unverified" }, undefined, now, rules)).toBe("unverified");
    expect(displayVerificationState({ status: "verified", lastSuccessAt: daysAgo(1) }, now, now, rules)).toBe("expired");
    expect(displayVerificationState({ status: "verified", lastSuccessAt: daysAgo(1) }, daysAgo(-1), now, rules)).toBe("verified");
  });
  it("respects edited thresholds", () => {
    expect(isVerificationStale(daysAgo(10), now, { ...rules, staleAfterDays: 7 })).toBe(true);
  });
});

describe("success rate", () => {
  it("is withheld below 5 eligible records", () => {
    expect(successRate(4, 0, rules)).toBeNull();
    expect(successRate(0, 0, rules)).toBeNull();
  });
  it("is shown with its sample size at 5 or more", () => {
    expect(successRate(4, 1, rules)).toEqual({ percent: 80, successes: 4, sample: 5 });
  });
});

describe("manual recheck trigger", () => {
  it("triggers at 3 eligible failed votes, or when status is failed", () => {
    expect(needsManualRecheck({ status: "verified" }, 2, rules)).toBe(false);
    expect(needsManualRecheck({ status: "verified" }, 3, rules)).toBe(true);
    expect(needsManualRecheck({ status: "failed" }, 0, rules)).toBe(true);
  });
});
