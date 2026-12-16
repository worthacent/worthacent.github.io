import { Badge } from "@/components/ui/badge";

const LABELS = {
  pending: { label: "Waiting for review", tone: "info" },
  approved: { label: "Published", tone: "verified" },
  rejected: { label: "Not published", tone: "danger" },
  removed: { label: "Removed", tone: "neutral" },
} as const;

export function ContributionStatus({ status }: { status: keyof typeof LABELS }) {
  const s = LABELS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
