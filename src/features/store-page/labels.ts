/** Client-safe store page wording helpers. */
import type { ActivityKind } from "@/features/home/types";
import type { VerificationEvent } from "./types";

/** Maps a trusted verification record to the approved activity wording (P3-4). */
export function activityKind(e: Pick<VerificationEvent, "source" | "result">): ActivityKind {
  const ok = e.result === "success";
  if (e.source === "admin") return ok ? "team_check_worked" : "team_check_failed";
  if (e.source === "merchant") return ok ? "merchant_confirmed" : "merchant_reported_failed";
  return ok ? "shopper_report_worked" : "shopper_report_failed";
}
