import { Badge, type BadgeTone } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import { CONTENT_STATUS_LABELS, type ContentStatus } from "@/features/content/limits";

/** Server-rendered pieces of the content admin (Phase 8E, D-081). */

const TONE: Record<ContentStatus, BadgeTone> = { published: "verified", draft: "neutral", archived: "danger" };

export function ContentStatusBadge({ status }: { status: ContentStatus }) {
  return <Badge tone={TONE[status]}>{CONTENT_STATUS_LABELS[status]}</Badge>;
}

/** Shown until the owner approves the 8E database change (articles, authors, seo_metadata). */
export function ContentNotReady({ what }: { what: string }) {
  return (
    <EmptyState
      className="rounded-card border border-border bg-white"
      title={`${what} are not available yet`}
      description="Their database change has not been applied. After the owner approves it, run npm run db:init."
    />
  );
}
