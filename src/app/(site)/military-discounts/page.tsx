import type { Metadata } from "next";
import { Suspense } from "react";
import { DirectoryLoading } from "@/components/directory/directory-loading";
import { audienceMetadata, AudienceRouteContent } from "../_deals/audience-route";

export function generateMetadata(): Promise<Metadata> {
  return audienceMetadata("military");
}

/** /military-discounts/ (MASTER_PROMPT §9, Phase 6): live offers staff marked for this audience. */
export default function MilitaryDiscountsRoute() {
  return (
    <Suspense fallback={<DirectoryLoading />}>
      <AudienceRouteContent audience="military" />
    </Suspense>
  );
}
