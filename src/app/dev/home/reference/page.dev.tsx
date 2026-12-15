import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import type { NavOptions } from "@/config/navigation";
import { HomeHero, PopularStoreChips } from "@/components/home/hero";
import { HomeSections } from "@/components/home/sections";
import { SearchCombobox } from "@/components/layout/search-combobox";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { referenceNav, referenceView } from "./_data";

/**
 * DEVELOPMENT-ONLY HOMEPAGE PREVIEW WITH REAL REFERENCE DATA (D-055).
 * - `.dev.tsx`: absent from production builds; notFound() is a second layer.
 * - Production components with genuine merchant names, official domains,
 *   factual descriptions, real categories and computed US holiday dates.
 * - No offers, counts, verification, activity, reviews or statistics are shown
 *   next to these real brands, because none exist. The synthetic-fixture preview
 *   (/dev/home/) stays the place to test those components.
 */
export const metadata: Metadata = { title: "Homepage preview, real reference data (development)", robots: { index: false, follow: false } };

type SearchParams = Promise<{ logos?: string | string[] }>;

/** `?logos=initials` shows merchant initials only, as production does until logo rights are confirmed (D-059). */
export default function ReferencePreview({ searchParams }: { searchParams: SearchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <Suspense fallback={null}>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const initials = (await searchParams).logos === "initials";
  const now = new Date();
  const nav: NavOptions = { includePlanned: true };
  const preview = referenceNav(now);
  const view = referenceView({ logos: !initials });

  return (
    <>
      <div role="note" className="bg-featured-bg px-4 py-2 text-center text-sm font-medium text-featured-fg">
        Development preview with real reference data: merchant names, official websites, categories and US holiday dates. No offers,
        coupon counts or verification are shown, because none exist yet, and no partnership is implied.{" "}
        <Link href={initials ? "/dev/home/reference/" : "/dev/home/reference/?logos=initials"} className="underline">
          {initials ? "Show dev-only logos" : "Show initials, as production does"}
        </Link>{" "}
        ·{" "}
        <Link href="/dev/home/" className="underline">
          Synthetic test preview
        </Link>
      </div>
      <SiteHeader preview={preview} sticky={false} />
      <main id="content" tabIndex={-1} className="flex-1 focus:outline-none">
        <HomeHero
          search={<SearchCombobox variant="hero" includePlanned sampleStores={preview.stores} />}
          chips={view.chips ? <PopularStoreChips stores={view.chips} nav={nav} heading="Stores:" /> : undefined}
        />
        <HomeSections view={view} nav={nav} />
      </main>
      <SiteFooter preview={preview} />
    </>
  );
}
