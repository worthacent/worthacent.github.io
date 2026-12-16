import type { Metadata } from "next";
import { ObjectId } from "mongodb";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireViewer } from "@/lib/auth/viewer";
import { listOwnSubmissions } from "@/features/submissions/repository";
import { AccountHeading, AccountLoading } from "@/components/account/account-page";
import { SubmissionHistory } from "@/components/account/submission-history";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "My coupons", robots: { index: false, follow: false } };

export default function CouponsPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <CouponsHistory />
    </Suspense>
  );
}

async function CouponsHistory() {
  const viewer = await requireViewer("/account/coupons/");
  const rows = await listOwnSubmissions(await getDb(), new ObjectId(viewer.userId), "coupon");
  return (
    <>
      <AccountHeading
        title="My coupons"
        description="Your submissions and their review status. Moderators give a reason when something is not published."
        action={rows.length ? <ButtonLink href="/submit-coupon/" variant="outline">Submit a coupon</ButtonLink> : undefined}
      />
      <SubmissionHistory rows={rows} kind="coupon" />
    </>
  );
}
