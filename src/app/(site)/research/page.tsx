import type { Metadata } from "next";
import { Suspense } from "react";
import { DirectoryLoading } from "@/components/directory/directory-loading";
import { ContentList, contentListMetadata, type SearchParams } from "../blog/content-list";

export function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  return contentListMetadata("research", searchParams);
}

export default function ResearchRoute({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DirectoryLoading label="Loading research" />}>
      <ContentList which="research" searchParams={searchParams} />
    </Suspense>
  );
}
