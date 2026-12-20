import type { Metadata } from "next";
import { Suspense } from "react";
import { isRouteShown } from "@/config/navigation";
import { defaultOpenGraph } from "@/config/brand";
import { SITE } from "@/config/site";
import { applyPageSeo, getPageSeo } from "@/features/seo/overrides";
import { HomeHero } from "@/components/home/hero";
import { HOME_DESCRIPTION, HOME_TITLE } from "@/config/home-meta";
import { HomeSectionsLoading } from "@/components/home/sections-loading";
import { SearchCombobox } from "@/components/layout/search-combobox";
import { HomeActivity, HomeChips, HomeContent } from "./_home/loaders";

const HOME_METADATA: Metadata = {
  title: { absolute: HOME_TITLE },
  description: HOME_DESCRIPTION,
  // Spreads the brand defaults (default sharing image) because openGraph replaces the layout's object.
  openGraph: { ...defaultOpenGraph, title: HOME_TITLE, description: HOME_DESCRIPTION },
  // The canonical URL is published at launch, together with indexing.
  ...(SITE.indexable && SITE.url ? { alternates: { canonical: `${SITE.url}/` } } : {}),
};

/** The generated homepage metadata with its SEO settings applied (Phase 8E, D-081). */
export async function generateMetadata(): Promise<Metadata> {
  return applyPageSeo(HOME_METADATA, await getPageSeo("home"), { absoluteTitle: true });
}

/**
 * Homepage (MASTER_PROMPT §8, Phase 3). The hero text is static and
 * prerendered; every data section streams in from real records and appears
 * only when it has enough of them (D-044). The header search and the hero
 * search appear once store pages exist (Phase 4).
 */
export default function HomePage() {
  return (
    <>
      <HomeHero
        search={isRouteShown("store") ? <SearchCombobox variant="hero" /> : undefined}
        chips={
          <Suspense fallback={null}>
            <HomeChips />
          </Suspense>
        }
        activity={
          <Suspense fallback={null}>
            <HomeActivity />
          </Suspense>
        }
      />
      {/* Reserves space while the sections stream in, so the footer does not shift (CLS). */}
      <Suspense fallback={<HomeSectionsLoading />}>
        <HomeContent />
      </Suspense>
    </>
  );
}
