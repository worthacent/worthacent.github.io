import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import type { NavOptions } from "@/config/navigation";
import type { RevealOffer } from "@/features/store-page/types";
import { selectStorePageView, type StoreLinks } from "@/features/store-page/view";
import { Alert } from "@/components/ui/alert";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { RevealDialog } from "@/components/store/reveal-dialog";
import { StorePage } from "@/components/store/store-page";
import { sampleReveal, sampleStoreData } from "./_preview/fixtures";

/**
 * DEVELOPMENT-ONLY STORE PAGE PREVIEW (Phase 4).
 * - `.dev.tsx` pages exist only under `next dev`; notFound() is a second layer.
 * - Renders the PRODUCTION store page components and view rules with a
 *   FICTIONAL sample merchant and labelled sample offers that never touch MongoDB.
 * - The whole coupon journey works: Show Code opens the reveal in a new tab
 *   while this tab goes to a preview "redirect" page (no merchant, no click
 *   recorded); Copy, feedback (not saved), Get Deal and Visit Store.
 * - `?state=empty` shows a store with no active offers.
 */
export const metadata: Metadata = { title: "Store page preview (development)", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const NAV: NavOptions = {};
const BASE = "/dev/store/";

const LINKS: StoreLinks = {
  offer: (offerId) => ({ revealHref: `${BASE}?offer=${offerId}`, outHref: `${BASE}out/?offer=${offerId}` }),
  dealOut: (dealId) => `${BASE}out/?deal=${dealId}`,
  visit: `${BASE}out/?visit=1`,
};

export default function StorePreview({ searchParams }: { searchParams: SearchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <Suspense fallback={null}>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const empty = sp.state === "empty";
  const offerParam = typeof sp.offer === "string" ? sp.offer : undefined;
  const now = new Date();
  const view = selectStorePageView(sampleStoreData(now, empty), { now, links: LINKS });

  let reveal: React.ReactNode = null;
  if (offerParam !== undefined) {
    const sample = empty ? null : sampleReveal(now, offerParam);
    const shown = [view.best, ...view.verified, ...view.other, ...view.codelessOffers].find((o) => o?.offerId === offerParam);
    if (sample && shown) {
      const offer: RevealOffer = { ...sample, headline: shown.headline, state: shown.state, shopHref: LINKS.offer(sample.offerId).outHref };
      reveal = <RevealDialog offer={offer} store={view.store} closeHref={empty ? `${BASE}?state=empty` : BASE} preview />;
    } else {
      reveal = (
        <Alert tone="warning" title="This offer is no longer available">
          It may have ended or been removed. The current {view.store.name} offers are listed below.
        </Alert>
      );
    }
  }

  return (
    <>
      <div role="note" className="bg-featured-bg px-4 py-2 text-center text-sm font-medium text-featured-fg">
        Development preview: a fictional store with sample offers and codes (not from the database). Nothing you do here is saved or recorded.{" "}
        <Link href={empty ? BASE : `${BASE}?state=empty`} className="underline">
          {empty ? "Show sample offers" : "Show a store with no offers"}
        </Link>
      </div>
      <SiteHeader sticky={false} />
      <main id="content" tabIndex={-1} className="flex-1 focus:outline-none">
        <StorePage view={view} nav={NAV} reveal={reveal} relatedHref={() => `${BASE}?state=empty`} />
      </main>
      <SiteFooter />
    </>
  );
}
