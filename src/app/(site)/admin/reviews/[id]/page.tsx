import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { can } from "@/lib/auth/permissions";
import { requireAdmin } from "@/lib/auth/viewer";
import { oneParam } from "@/features/admin/catalog/shared";
import { loadReviewDetail } from "@/features/admin/moderation/repository";
import { REVIEW_REPORT_REASON_LABELS } from "@/features/review-reports/model";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { ReviewDecisionForm } from "@/components/admin/moderation-forms";
import { ContributorPanel, DecisionBadge, HistoryList, Panel } from "@/components/admin/moderation-ui";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Review", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ReviewPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Review params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const REPORT_STATUS = { open: "Open", dismissed: "Dismissed", actioned: "Review removed" } as const;

async function Review({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const viewer = await requireAdmin("moderation.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const detail = await loadReviewDetail(await getDb(), id);
  if (!detail) notFound();
  const { doc, store } = detail;
  const own = String(doc.userId) === viewer.userId;
  const openReports = detail.reports.filter((r) => r.status === "open").length;
  return (
    <>
      <AdminHeading
        title={doc.title}
        back={{ href: "/admin/reviews/", label: "Reviews" }}
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <DecisionBadge status={doc.status} />
            <span className="text-muted-strong">Review of {store?.name ?? "an unknown store"}</span>
            {doc.status === "approved" && store?.published ? (
              <Link href={`/store/${store.slug}/reviews/`} className={tableLink}>
                View the store&apos;s reviews
              </Link>
            ) : null}
          </span>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Review" testId="review-body">
            <p className="font-medium text-heading">{doc.rating} out of 5 stars</p>
            <p className="mt-2 break-words whitespace-pre-line">{doc.body}</p>
            <p className="mt-2 text-muted-strong">
              By {doc.authorName ?? detail.author.name} · written {adminDate(doc.createdAt)}
              {(doc.editCount ?? 0) > 0 ? ` · edited ${doc.editCount} ${doc.editCount === 1 ? "time" : "times"}` : ""}
            </p>
            {doc.moderationNotes ? <p className="mt-2">Reason given: {doc.moderationNotes}</p> : null}
          </Panel>
          {detail.reports.length ? (
            <Panel title={`Reports (${openReports} open)`} testId="reports">
              <ul className="flex flex-col gap-3">
                {detail.reports.map((r) => (
                  <li key={r.id} className="border-l-2 border-border pl-3">
                    <p className="font-medium text-heading">
                      {REVIEW_REPORT_REASON_LABELS[r.reason]} <Badge tone={r.status === "open" ? "danger" : "neutral"}>{REPORT_STATUS[r.status]}</Badge>
                    </p>
                    <p className="text-muted-strong">
                      {r.reporterName} · {adminDate(r.createdAt)}
                    </p>
                    {r.note ? <p className="mt-1 break-words whitespace-pre-line">{r.note}</p> : null}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
          {own ? <Alert tone="info">This is your own review. Another moderator must decide it.</Alert> : <ReviewDecisionForm id={id} status={doc.status} openReports={openReports} />}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <ContributorPanel who={detail.author} canOpenProfile={can(viewer.role, "users.view")} />
          <Panel title="History" testId="history">
            <HistoryList entries={detail.history} created={{ at: doc.createdAt, by: detail.author.name }} />
          </Panel>
        </div>
      </div>
    </>
  );
}
