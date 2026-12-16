import type { Metadata } from "next";
import { Suspense } from "react";
import { DirectoryLoading } from "@/components/directory/directory-loading";
import { storesMetadata, StoresRouteContent, type SearchParams } from "./stores-route";

export function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  return storesMetadata(null, searchParams);
}

/** /stores/ (MASTER_PROMPT §15, Phase 5): every published store A–Z, filterable by category, paginated. */
export default function StoresRoute({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DirectoryLoading />}>
      <StoresRouteContent letter={null} searchParams={searchParams} />
    </Suspense>
  );
}
