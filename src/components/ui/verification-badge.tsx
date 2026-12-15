import { BadgeCheck, CircleHelp, CircleX, Clock } from "lucide-react";
import type { DisplayVerificationState } from "@/features/verification/rules";
import { Badge, type BadgeTone } from "./badge";

const STATES: Record<DisplayVerificationState, { tone: BadgeTone; text: string; Icon: typeof BadgeCheck }> = {
  verified: { tone: "verified", text: "Verified", Icon: BadgeCheck },
  // Amber = outdated verification (owner, Phase 3 review).
  stale: { tone: "featured", text: "Verification out of date", Icon: Clock },
  unverified: { tone: "neutral", text: "Not verified yet", Icon: CircleHelp },
  failed: { tone: "danger", text: "Failed verification", Icon: CircleX },
  expired: { tone: "danger", text: "Expired", Icon: Clock },
};

/**
 * Shows a state computed by `displayVerificationState()` from real records
 * (Phase 1 rules). It never decides a state itself.
 */
export function VerificationBadge({ state }: { state: DisplayVerificationState }) {
  const { tone, text, Icon } = STATES[state];
  return (
    <Badge tone={tone} icon={<Icon aria-hidden="true" className="size-3.5" />}>
      {text}
    </Badge>
  );
}
