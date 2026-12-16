import type { Metadata } from "next";
import { ObjectId } from "mongodb";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireViewer } from "@/lib/auth/viewer";
import { listOwnSubmissions } from "@/features/submissions/repository";
import { AccountHeading, AccountLoading } from "@/components/account/account-page";
import { SubmissionHistory } from "@/components/account/submission-history";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "My deals", robots: { index: false, follow: false } };

export default function DealsPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <DealsHistory />
    </Suspense>
  );
}

async function DealsHistory() {
  const viewer = await requireViewer("/account/deals/");
  const rows = await listOwnSubmissions(await getDb(), new ObjectId(viewer.userId), "deal");
  return (
    <>
      <AccountHeading
        title="My deals"
        description="Your submissions and their review status. Moderators give a reason when something is not published."
        action={rows.length ? <ButtonLink href="/submit-deal/" variant="outline">Add a hot deal</ButtonLink> : undefined}
      />
      <SubmissionHistory rows={rows} kind="deal" />
    </>
  );
}
