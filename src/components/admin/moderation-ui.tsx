import Link from "next/link";
import type { ContributorSummary, HistoryEntry } from "@/features/admin/moderation/repository";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { adminDate, tableLink } from "./catalog-ui";

/** Shared read-only blocks of the moderation pages (Phase 8C, D-079). */

export const DECISION_TONE: Record<string, BadgeTone> = { pending: "info", approved: "verified", rejected: "danger", removed: "danger" };
export const DECISION_LABEL: Record<string, string> = { pending: "Waiting", approved: "Approved", rejected: "Rejected", removed: "Removed" };

export function DecisionBadge({ status }: { status: string }) {
  return <Badge tone={DECISION_TONE[status] ?? "neutral"}>{DECISION_LABEL[status] ?? status}</Badge>;
}

const ACTION_TEXT: Record<string, string> = {
  "submission.approve": "Approved",
  "submission.reject": "Rejected",
  "review.approve": "Approved",
  "review.reject": "Rejected",
  "review.remove": "Removed from the site",
  "review.reports_dismiss": "Reports dismissed",
};

export function Panel({ title, children, testId }: { title: string; children: React.ReactNode; testId?: string }) {
  return (
    <section aria-label={title} className="rounded-card border border-border bg-white p-4 sm:p-5" data-testid={testId}>
      <h2 className="text-h3">{title}</h2>
      <div className="mt-3 text-sm">{children}</div>
    </section>
  );
}

export function HistoryList({ entries, created }: { entries: HistoryEntry[]; created: { at: Date; by: string } }) {
  return (
    <ol className="flex flex-col gap-3">
      {entries.map((e) => (
        <li key={e.id} className="border-l-2 border-border pl-3">
          <p className="font-medium text-heading">
            {ACTION_TEXT[e.action] ?? e.action} by {e.actorName}
          </p>
          <p className="text-muted-strong">{adminDate(e.at)}</p>
          {e.edited?.length ? <p className="text-muted-strong">Corrected before approval: {e.edited.join(", ")}</p> : null}
          {e.reason ? <p className="mt-1 break-words whitespace-pre-line">Reason: {e.reason}</p> : null}
        </li>
      ))}
      <li className="border-l-2 border-border pl-3">
        <p className="font-medium text-heading">Submitted by {created.by}</p>
        <p className="text-muted-strong">{adminDate(created.at)}</p>
      </li>
    </ol>
  );
}

export function ContributorPanel({ who, canOpenProfile }: { who: ContributorSummary; canOpenProfile: boolean }) {
  return (
    <Panel title="Contributor" testId="contributor">
      <p className="font-medium text-heading">
        {who.id && canOpenProfile ? (
          <Link href={`/admin/users/${who.id}/`} className={tableLink}>
            {who.name}
          </Link>
        ) : (
          who.name
        )}
        {who.suspended ? <Badge tone="danger" className="ml-2">Suspended</Badge> : null}
      </p>
      {who.memberSince ? <p className="text-muted-strong">Member since {adminDate(who.memberSince)}</p> : null}
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted-strong">Submissions</dt>
        <dd>
          {who.submissions.approved} approved, {who.submissions.rejected} rejected, {who.submissions.pending} waiting
        </dd>
        <dt className="text-muted-strong">Reviews</dt>
        <dd>
          {who.reviews.approved} published, {who.reviews.rejected + who.reviews.removed} rejected or removed, {who.reviews.pending} waiting
        </dd>
      </dl>
    </Panel>
  );
}

export function Signals({ duplicates, signals, warnings }: { duplicates: string[]; signals: string[]; warnings: string[] }) {
  if (!duplicates.length && !signals.length && !warnings.length) return null;
  return (
    <div className="flex flex-col gap-3" data-testid="signals">
      {warnings.map((w) => (
        <Alert key={w} tone="warning">
          {w}
        </Alert>
      ))}
      {duplicates.length ? (
        <Alert tone="warning" title="Possible duplicate">
          <ul className="list-disc pl-5">
            {duplicates.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      {signals.length ? (
        <Alert tone="info" title="Check carefully">
          <ul className="list-disc pl-5">
            {signals.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <p className="mt-1">These hints come from this account&apos;s records. They do not decide anything by themselves.</p>
        </Alert>
      ) : null}
    </div>
  );
}
