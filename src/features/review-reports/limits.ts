/** Review-report reasons and limits, shared by the browser form and the server (no server imports). */
export const REVIEW_REPORT_REASONS = ["spam", "offensive", "personal_info", "not_relevant", "fake", "other"] as const;
export type ReviewReportReason = (typeof REVIEW_REPORT_REASONS)[number];
export const REVIEW_REPORT_NOTE_MAX = 500;

export const REVIEW_REPORT_REASON_LABELS: Record<ReviewReportReason, string> = {
  spam: "Spam or advertising",
  offensive: "Offensive or abusive language",
  personal_info: "Contains personal information",
  not_relevant: "Not about this store",
  fake: "Looks fake or written by someone involved with the store",
  other: "Something else",
};
