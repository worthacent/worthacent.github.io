import type { Metadata } from "next";
import { Suspense } from "react";
import { DirectoryLoading } from "@/components/directory/directory-loading";
import { ContentList, contentListMetadata, type SearchParams } from "./content-list";

export function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  return contentListMetadata("blog", searchParams);
}

export default function BlogRoute({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DirectoryLoading label="Loading articles" />}>
      <ContentList which="blog" searchParams={searchParams} />
    </Suspense>
  );
}
