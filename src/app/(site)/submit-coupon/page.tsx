import type { Metadata } from "next";
import { Suspense } from "react";
import { PRIVATE_PAGE_METADATA } from "@/features/accounts/page-helpers";
import { contributePageData } from "@/features/community/page-data";
import { ContributeShell, ContributorGate } from "@/components/community/contributor-gate";
import { CouponSubmitForm } from "@/components/community/submit-forms";
import { AuthLoading } from "@/components/account/auth-shell";

export const metadata: Metadata = { title: "Submit a coupon", ...PRIVATE_PAGE_METADATA };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AuthLoading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: SearchParams }) {
  const { availability, viewer, stores, selected } = await contributePageData((await searchParams).store);
  return (
    <ContributeShell title="Submit a coupon" intro="Share a public coupon code or offer. A moderator checks it before it appears, and it is shown as not yet verified.">
      <ContributorGate availability={availability} viewer={viewer} nextPath="/submit-coupon/">
        <CouponSubmitForm stores={stores} selected={selected} />
      </ContributorGate>
    </ContributeShell>
  );
}
