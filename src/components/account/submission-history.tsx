import Link from "next/link";
import type { SubmissionRow } from "@/features/submissions/repository";
import { EmptyState } from "@/components/ui/states";
import { ButtonLink } from "@/components/ui/button";
import { ContributionStatus } from "./status-badge";
import { shortDate } from "./account-page";

export function SubmissionHistory({ rows, kind }: { rows: SubmissionRow[]; kind: "coupon" | "deal" }) {
  const submitHref = kind === "deal" ? "/submit-deal/" : "/submit-coupon/";
  if (!rows.length) {
    return (
      <EmptyState
        title={kind === "deal" ? "No deals submitted yet" : "No coupons submitted yet"}
        description="What you submit appears here with its review status."
        action={<ButtonLink href={submitHref}>{kind === "deal" ? "Add a hot deal" : "Submit a coupon"}</ButtonLink>}
      />
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.id} className="rounded-card border border-border bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold break-words text-heading">{r.title}</p>
              <p className="text-sm text-muted-strong">
                {r.storeSlug ? (
                  <Link href={`/store/${r.storeSlug}/`} className="underline underline-offset-2 hover:text-brand-700">
                    {r.storeName}
                  </Link>
                ) : (
                  r.storeName
                )}{" "}
                · submitted {shortDate(r.createdAt)}
                {r.moderatedAt ? ` · decided ${shortDate(r.moderatedAt)}` : ""}
              </p>
            </div>
            <ContributionStatus status={r.status} />
          </div>
          {r.reason ? (
            <p className="mt-3 rounded-control bg-bg-alt p-3 text-sm">
              <span className="font-semibold">Moderator’s reason:</span> {r.reason}
            </p>
          ) : null}
          {r.resultHref ? (
            <p className="mt-3 text-sm">
              <Link href={r.resultHref} className="inline-flex min-h-11 items-center font-medium text-brand-700 underline underline-offset-2">
                View it on the site
              </Link>
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
