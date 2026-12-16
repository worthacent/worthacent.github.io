import type { Metadata } from "next";
import Link from "next/link";
import { ObjectId } from "mongodb";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireViewer } from "@/lib/auth/viewer";
import { listOwnReviews } from "@/features/reviews/repository";
import { MAX_REVIEW_EDITS } from "@/features/reviews/model";
import { AccountHeading, AccountLoading, shortDate } from "@/components/account/account-page";
import { ContributionStatus } from "@/components/account/status-badge";
import { StarRating } from "@/components/reviews/star-rating";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "My reviews", robots: { index: false, follow: false } };

export default function ReviewsPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Reviews />
    </Suspense>
  );
}

async function Reviews() {
  const viewer = await requireViewer("/account/reviews/");
  const rows = await listOwnReviews(await getDb(), new ObjectId(viewer.userId));
  return (
    <>
      <AccountHeading
        title="My reviews"
        description="One review per store. Editing a review sends it back for moderation, and it is hidden until approved again."
        action={rows.length ? <ButtonLink href="/submit-review/" variant="outline">Write a review</ButtonLink> : undefined}
      />
      {rows.length === 0 ? (
        <EmptyState title="No reviews yet" description="Share your experience with a store." action={<ButtonLink href="/submit-review/">Write a review</ButtonLink>} />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => {
            const editsLeft = MAX_REVIEW_EDITS - (r.editCount ?? 0);
            return (
              <li key={r._id.toHexString()} className="rounded-card border border-border bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm text-muted-strong">
                      <Link href={`/store/${r.storeSlug}/`} className="font-medium underline underline-offset-2 hover:text-brand-700">
                        {r.storeName}
                      </Link>{" "}
                      · {shortDate(r.createdAt)}
                      {(r.editCount ?? 0) > 0 ? ` · edited ${shortDate(r.updatedAt)}` : ""}
                    </p>
                    <StarRating value={r.rating} className="mt-1" />
                    <p className="mt-1 font-semibold break-words text-heading">{r.title}</p>
                  </div>
                  <ContributionStatus status={r.status} />
                </div>
                <p className="mt-2 text-sm break-words whitespace-pre-line">{r.body}</p>
                {r.status === "rejected" && r.moderationNotes ? (
                  <p className="mt-3 rounded-control bg-bg-alt p-3 text-sm">
                    <span className="font-semibold">Moderator’s reason:</span> {r.moderationNotes}
                  </p>
                ) : null}
                {editsLeft > 0 ? (
                  <p className="mt-2">
                    <Link href={`/submit-review/?store=${r.storeSlug}`} className="inline-flex min-h-11 items-center text-sm font-medium text-brand-700 underline underline-offset-2">
                      Edit this review<span className="sr-only"> of {r.storeName}</span>
                    </Link>
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-muted-strong">This review has reached its edit limit.</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
