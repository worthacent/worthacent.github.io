import { connection } from "next/server";
import { cache } from "react";
import { HOW_WE_VERIFY_APPROVED } from "@/config/how-we-verify";
import { isRouteShown, routeHref, type NavOptions } from "@/config/navigation";
import { SITE } from "@/config/site";
import { getCachedHomeData } from "@/features/home/cached";
import { homeJsonLd, jsonLdString } from "@/features/home/jsonld";
import { selectHomeView } from "@/features/home/view";
import type { HomeView } from "@/features/home/types";
import { safeErrorMessage } from "@/lib/errors";
import { ActivityPanel } from "@/components/home/activity-panel";
import { PopularStoreChips } from "@/components/home/hero";
import { HomeSections } from "@/components/home/sections";

/** Production: only routes that exist (D-032). */
const NAV: NavOptions = {};

/**
 * Request-time homepage view. `connection()` keeps database reads out of the
 * build (D-052); the data itself comes from the in-memory 'use cache' entry.
 * React cache() shares one result between the three parts of the page.
 * If the database is unavailable, the data sections are simply omitted and the
 * static hero still renders (no error page, no invented fallback content).
 */
const homeView = cache(async function homeView(): Promise<HomeView | null> {
  await connection();
  try {
    const data = await getCachedHomeData();
    return selectHomeView(data, {
      now: new Date(),
      howWeVerifyApproved: HOW_WE_VERIFY_APPROVED,
      azDirectoryAvailable: isRouteShown("storesLetter", NAV),
    });
  } catch (err) {
    console.error("[home]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    return null;
  }
});

export async function HomeChips() {
  const view = await homeView();
  return view?.chips ? <PopularStoreChips stores={view.chips} nav={NAV} /> : null;
}

export async function HomeActivity() {
  const view = await homeView();
  return view?.activity ? <ActivityPanel events={view.activity} /> : null;
}

export async function HomeContent() {
  const view = await homeView();
  if (!view) return null;
  const storeLinks = isRouteShown("store", NAV) ? (view.popularStores ?? []).map((s) => ({ name: s.name, path: routeHref("store", { slug: s.slug }) })) : [];
  const jsonLd = homeJsonLd({ siteUrl: SITE.indexable ? SITE.url : undefined, searchAvailable: isRouteShown("search", NAV), linkedStores: storeLinks });
  return (
    <>
      {jsonLd.map((d) => (
        // JSON-LD must be inline. jsonLdString() escapes "<", so the content cannot close the script element.
        // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
        <script key={(d as { "@type": string })["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(d) }} />
      ))}
      <HomeSections view={view} nav={NAV} />
    </>
  );
}
