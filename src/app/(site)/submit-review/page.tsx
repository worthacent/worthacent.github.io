import type { Metadata } from "next";
import { ObjectId } from "mongodb";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { PRIVATE_PAGE_METADATA } from "@/features/accounts/page-helpers";
import { contributePageData } from "@/features/community/page-data";
import { findOwnReview } from "@/features/reviews/repository";
import { ContributeShell, ContributorGate } from "@/components/community/contributor-gate";
import { ReviewForm } from "@/components/community/submit-forms";
import { AuthLoading } from "@/components/account/auth-shell";

export const metadata: Metadata = { title: "Write a review", ...PRIVATE_PAGE_METADATA };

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
  let existing: { rating: number; title: string; body: string; status: string } | undefined;
  if (viewer?.emailVerified && selected) {
    const db = await getDb();
    const store = await col(db, "stores").findOne({ slug: selected, status: "published" }, { projection: { _id: 1 } });
    const own = store ? await findOwnReview(db, new ObjectId(viewer.userId), store._id) : null;
    if (own) existing = { rating: own.rating, title: own.title, body: own.body, status: own.status };
  }
  const storeName = stores.find((s) => s.slug === selected)?.name;
  return (
    <ContributeShell
      title={storeName ? `Review ${storeName}` : "Write a review"}
      intro="Share your own experience with a store. One review per store; a moderator checks it before it appears."
    >
      <ContributorGate availability={availability} viewer={viewer} nextPath={selected ? `/submit-review/?store=${selected}` : "/submit-review/"}>
        <ReviewForm stores={stores} selected={selected} existing={existing} />
      </ContributorGate>
    </ContributeShell>
  );
}
