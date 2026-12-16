import type { Metadata } from "next";
import { Suspense } from "react";
import { DirectoryLoading } from "@/components/directory/directory-loading";
import { categoryMetadata, CategoryRouteContent, type SearchParams } from "../../category-route";

type Params = Promise<{ slug: string; subcategory: string }>;

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: SearchParams }): Promise<Metadata> {
  const { slug, subcategory } = await params;
  return categoryMetadata(slug, subcategory, searchParams);
}

/** /category/{slug}/{subcategory}/ (MASTER_PROMPT §16, Phase 5): a subcategory, resolved within its parent. */
export default function SubcategoryRoute({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DirectoryLoading label="Loading category" />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { slug, subcategory } = await params;
  return <CategoryRouteContent slug={slug} sub={subcategory} searchParams={searchParams} />;
}
