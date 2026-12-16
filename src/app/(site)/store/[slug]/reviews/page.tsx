import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { getCachedStoreReviews } from "@/features/reviews/cached";
import { safeErrorMessage } from "@/lib/errors";
import { SITE } from "@/config/site";
import { StoreReviews } from "@/components/reviews/store-reviews";
import { AccountLoading } from "@/components/account/account-page";
import { Container } from "@/components/ui/container";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function pageParam(raw: string | string[] | undefined): number | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v === undefined) return 1;
  if (!/^[1-9]\d{0,3}$/.test(v)) return null;
  return Number(v);
}

const load = cache(async (slug: string, page: number) => {
  await connection();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  try {
    return await getCachedStoreReviews(slug, page);
  } catch (err) {
    console.error("[store-reviews]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Reviews unavailable");
  }
});

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: SearchParams }): Promise<Metadata> {
  const { slug } = await params;
  const page = pageParam((await searchParams).page);
  const data = page ? await load(slug, page).catch(() => null) : null;
  if (!data) return { title: "Reviews not found", robots: { index: false } };
  return {
    title: `${data.store.name} reviews`,
    description: data.summary.count
      ? `${data.summary.count} member reviews of ${data.store.name}, average ${data.summary.average} out of 5.`
      : `Member reviews of ${data.store.name}.`,
    // No reviews, or a later page: not indexable (thin or duplicate content).
    robots: { index: SITE.indexable && data.summary.count > 0 && page === 1, follow: true },
  };
}

export default function StoreReviewsRoute({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Container className="py-8"><AccountLoading /></Container>}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { slug } = await params;
  const page = pageParam((await searchParams).page);
  if (!page) notFound();
  const data = await load(slug, page);
  if (!data || (page > 1 && data.reviews.length === 0)) notFound();
  return <StoreReviews data={data} />;
}
