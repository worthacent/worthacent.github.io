import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import type { NavOptions } from "@/config/navigation";
import { selectHomeView } from "@/features/home/view";
import { ActivityPanel } from "@/components/home/activity-panel";
import { HomeHero, PopularStoreChips } from "@/components/home/hero";
import { HomeSections } from "@/components/home/sections";
import { SearchCombobox } from "@/components/layout/search-combobox";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SAMPLE_PREVIEW } from "../components/_showcase/sample-data";
import { emptyFixtures, homeFixtures } from "./_preview/fixtures";

/**
 * DEVELOPMENT-ONLY FULL HOMEPAGE PREVIEW (D-046).
 * - `.dev.tsx` is a page extension only under `next dev`, so production builds
 *   contain no /dev/home route; notFound() is a second layer.
 * - Renders the PRODUCTION components and the production visibility rules
 *   (selectHomeView) with labelled synthetic fixtures that never touch MongoDB.
 * - `?state=empty` shows what production shows today with an empty database.
 */
export const metadata: Metadata = { title: "Homepage preview (development)", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function HomePreview({ searchParams }: { searchParams: SearchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <Suspense fallback={null}>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { state } = await searchParams;
  const empty = state === "empty";
  const now = new Date();
  // Full preview: planned routes and the draft verification text are shown so the
  // final layout can be reviewed. Empty preview: exactly the production rules.
  const nav: NavOptions = { includePlanned: !empty };
  const view = selectHomeView(empty ? emptyFixtures(now) : homeFixtures(now), {
    now,
    howWeVerifyApproved: !empty,
    azDirectoryAvailable: !empty,
  });

  return (
    <>
      <div role="note" className="bg-featured-bg px-4 py-2 text-center text-sm font-medium text-featured-fg">
        Development preview with synthetic sample data (not from the database).{" "}
        {empty ? "Showing the empty-database state, as production shows today." : "Deal and store links open the other development previews."}{" "}
        <Link href={empty ? "/dev/home/" : "/dev/home/?state=empty"} className="underline">
          {empty ? "Show full preview" : "Show empty-database state"}
        </Link>
        {" · "}
        <Link href="/dev/home/reference/" className="underline">
          Real reference data
        </Link>
      </div>
      <SiteHeader preview={empty ? undefined : SAMPLE_PREVIEW} sticky={false} />
      <main id="content" tabIndex={-1} className="flex-1 focus:outline-none">
        <HomeHero
          search={empty ? undefined : <SearchCombobox variant="hero" includePlanned sampleStores={SAMPLE_PREVIEW.stores} />}
          chips={view.chips ? <PopularStoreChips stores={view.chips} nav={nav} /> : undefined}
          activity={view.activity ? <ActivityPanel events={view.activity} /> : undefined}
        />
        <HomeSections
          view={view}
          nav={nav}
          actionsAvailable={!empty}
          howWeVerifyDraft={!empty}
          dealHref={() => "/dev/deals/?view=deal"}
          storeHrefFor={() => "/dev/store/"}
        />
      </main>
      <SiteFooter preview={empty ? undefined : SAMPLE_PREVIEW} />
    </>
  );
}
