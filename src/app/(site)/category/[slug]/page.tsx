import type { Metadata } from "next";
import { Suspense } from "react";
import { DirectoryLoading } from "@/components/directory/directory-loading";
import { categoryMetadata, CategoryRouteContent, type SearchParams } from "../category-route";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: SearchParams }): Promise<Metadata> {
  const { slug } = await params;
  return categoryMetadata(slug, null, searchParams);
}

/** /category/{slug}/ (MASTER_PROMPT §16, Phase 5): a top-level category with its subcategories' stores. */
export default function CategoryRoute({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DirectoryLoading label="Loading category" />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { slug } = await params;
  return <CategoryRouteContent slug={slug} sub={null} searchParams={searchParams} />;
}
