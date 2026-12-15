import { DEFAULT_VERIFICATION_RULES } from "@/features/verification/model";

/**
 * "How We Verify" homepage text (P3-5). Revision 2, wording APPROVED by the
 * owner with corrections on 2026-12-15 (D-060): shopper reports that trigger a
 * recheck come from eligible, independent shoppers, and every number comes
 * from the configured verification settings. The section stays HIDDEN in
 * production (`approved` false) until the processes it describes exist; the
 * development preview shows it with that label.
 *
 * Every statement matches the rules in code (features/verification/rules.ts,
 * D-016, D-017, D-023). The numbers come from the CURRENT verification rules
 * (settings.verification_rules), so the text never contradicts the labels.
 *
 * Processes that do not exist yet: team checks and evidence review need the
 * admin tools (Phases 8–9), merchant confirmation needs merchant tools, and
 * shopper feedback ships with store pages (Phase 4). Publishing this section
 * should wait until those processes run (see the report).
 */
export const HOW_WE_VERIFY_APPROVED = false;

export type VerificationTextRules = { staleAfterDays: number; recheckFailedVoteThreshold: number };

export type HowWeVerifyContent = {
  approved: boolean;
  title: string;
  intro: string;
  statuses: { key: "verified" | "stale" | "failed" | "unverified" | "expired"; label: string; meaning: string }[];
  steps: { key: "team" | "merchant" | "evidence" | "freshness" | "feedback" | "recheck"; title: string; text: string }[];
  limits: { title: string; text: string };
};

export function howWeVerifyContent(rules: VerificationTextRules = DEFAULT_VERIFICATION_RULES): HowWeVerifyContent {
  const days = rules.staleAfterDays;
  const n = rules.recheckFailedVoteThreshold;
  return {
    approved: HOW_WE_VERIFY_APPROVED,
    title: "How we verify coupons",
    intro: `Every coupon on WorthACent shows a verification status based on recorded checks. A coupon is marked Verified only when its most recent check from a trusted source was successful and took place within the last ${days} days. Shopper votes are shown separately and never mark a coupon as verified.`,
    statuses: [
      { key: "verified", label: "Verified", meaning: `The most recent trusted check was successful and is less than ${days} days old.` },
      { key: "stale", label: "Verification out of date", meaning: `The coupon was verified before, but not in the last ${days} days. We show the date of the last successful check.` },
      { key: "failed", label: "Failed verification", meaning: "The most recent trusted check found that the coupon did not work." },
      { key: "unverified", label: "Not verified yet", meaning: "No trusted check has been recorded for this coupon." },
      { key: "expired", label: "Expired", meaning: "The offer's end date has passed." },
    ],
    steps: [
      { key: "team", title: "Checks by our team", text: "A member of the WorthACent team tries the coupon and records whether it worked." },
      { key: "merchant", title: "Merchant confirmation", text: "The merchant confirms whether the coupon is valid." },
      {
        key: "evidence",
        title: "Shopper evidence we have reviewed",
        text: "A shopper reports a checkout result with evidence, such as a screenshot showing the discount. It counts only after our team has reviewed and accepted the evidence.",
      },
      {
        key: "freshness",
        title: `Verification lasts ${days} days`,
        text: `A successful check keeps a coupon Verified for ${days} days. We may change this period, and the labels always follow the current one. When checks disagree, the most recent one counts. If a success and a failure are recorded at the same time, the failure counts.`,
      },
      {
        key: "feedback",
        title: "Shopper feedback is not verification",
        text: "Shoppers can tell us whether a coupon worked for them. Each shopper's latest answer counts once per coupon, and answers flagged as spam are not counted. Feedback is shown separately and never changes a coupon's status.",
      },
      {
        key: "recheck",
        title: "When we recheck",
        text: `A coupon goes on our recheck list when its latest trusted check failed, or when ${n === 1 ? "an eligible, independent shopper reports" : `${n} or more eligible, independent shoppers report`} that it did not work after its last trusted check. Each shopper counts once, and reports flagged as spam are not counted.`,
      },
    ],
    limits: {
      title: "Verification is not a guarantee",
      text: "Verified means the coupon worked when it was checked. Merchants can end offers early or limit them to certain products, customers, locations, order totals or numbers of uses, so a verified coupon may not work for every shopper. Always check the offer's terms before you buy.",
    },
  };
}
