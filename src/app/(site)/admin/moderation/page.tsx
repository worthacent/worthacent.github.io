import type { Metadata } from "next";
import { ObjectId } from "mongodb";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireStaff } from "@/lib/auth/viewer";
import { loadModerationQueue } from "@/features/submissions/repository";
import { AccountLoading, shortDate } from "@/components/account/account-page";
import { ModerationDecision } from "@/components/community/moderation-item";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Moderation queue", robots: { index: false, follow: false } };

/**
 * Minimal moderation queue (Phase 7, D-071). Moderators and administrators
 * only; everyone else gets the not-found page. The full admin area is Phase 8.
 */
export default function ModerationPage() {
  return (
    <Container className="py-8 sm:py-10">
      <Suspense fallback={<AccountLoading />}>
        <Queue />
      </Suspense>
    </Container>
  );
}

const KIND_LABEL = { coupon: "Coupon", deal: "Hot deal", review: "Review" } as const;

async function Queue() {
  const viewer = await requireStaff();
  const { items, pending } = await loadModerationQueue(await getDb(), new ObjectId(viewer.userId));
  return (
    <>
      <h1 className="text-h1">Moderation queue</h1>
      {/* Live: a decided item leaves the list, and the new counts are announced. */}
      <p className="mt-1 text-body" role="status" data-testid="queue-summary">
        {pending.submissions} coupon and deal {pending.submissions === 1 ? "submission" : "submissions"} and {pending.reviews}{" "}
        {pending.reviews === 1 ? "review" : "reviews"} waiting, oldest first. Approved coupons are published as not yet verified.
      </p>
      {items.length === 0 ? (
        <EmptyState className="mt-6 rounded-card border border-border bg-white" title="Nothing to review" description="New submissions and reviews appear here." />
      ) : (
        <ol className="mt-6 flex flex-col gap-4">
          {items.map((item) => {
            const title = item.fields.find((f) => f.label === "Title")?.value ?? KIND_LABEL[item.kind];
            return (
              <li key={`${item.kind}-${item.id}`}>
                <article aria-labelledby={`q-${item.id}`} className="rounded-card border border-border bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="brand">{KIND_LABEL[item.kind]}</Badge>
                    <span className="text-sm text-muted-strong">
                      {item.storeName}
                      {item.storeDomain ? ` (${item.storeDomain})` : ""} · by {item.submittedBy} · {shortDate(item.createdAt)}
                    </span>
                  </div>
                  <h2 id={`q-${item.id}`} className="mt-2 text-h3 break-words">
                    {title}
                  </h2>
                  {item.warnings.map((w) => (
                    <Alert key={w} tone="warning" className="mt-3">
                      {w}
                    </Alert>
                  ))}
                  <dl className="mt-3 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
                    {item.fields
                      .filter((f) => f.label !== "Title")
                      .map((f) => (
                        <div key={f.label} className="contents">
                          <dt className="font-medium text-muted-strong">{f.label}</dt>
                          <dd className="break-words whitespace-pre-line text-heading">{f.value}</dd>
                        </div>
                      ))}
                  </dl>
                  <p className="mt-3 text-xs text-muted-strong">Links are shown as text. Check them before approving; do not open unknown links.</p>
                  <div className="mt-4 border-t border-border pt-4">
                    <ModerationDecision kind={item.kind} id={item.id} title={title} ownContent={item.ownContent} />
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
