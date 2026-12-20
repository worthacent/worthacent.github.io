import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { defaultOpenGraph } from "@/config/brand";
import type { NavOptions } from "@/config/navigation";
import { SITE } from "@/config/site";
import { jsonLdString } from "@/features/home/jsonld";
import { getCachedDealsDirectory } from "@/features/deal-pages/cached";
import { DEALS_PAGE_SIZE, dealFiltersQuery, parseDealFilters } from "@/features/deal-pages/filters";
import { productionDealsLinks } from "@/features/deal-pages/links";
import { dealItemListJsonLd, dealsCanonical, dealsDirectoryDescription, dealsDirectoryTitle } from "@/features/deal-pages/seo";
import type { DealsDirectoryData } from "@/features/deal-pages/types";
import { breadcrumbJsonLd, directoryMetadata } from "@/features/directory/seo";
import { safeErrorMessage } from "@/lib/errors";
import { DealsDirectory } from "@/components/deals/deals-directory";
import { DirectoryLoading } from "@/components/directory/directory-loading";
import { applyPageSeo, getPageSeo } from "@/features/seo/overrides";

/** Production: only routes that exist (D-032). */
const NAV: NavOptions = {};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * Request-time data (D-052), shared by metadata and page. React cache() keys
 * on its arguments, so it takes the canonical query string (one per view)
 * and parses it back.
 */
const directory = cache(async function directory(query: string): Promise<DealsDirectoryData | null> {
  const filters = parseDealFilters(Object.fromEntries(new URLSearchParams(query)));
  if (!filters) return null;
  await connection();
  try {
    return await getCachedDealsDirectory(filters);
  } catch (err) {
    console.error("[deals]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Deals unavailable");
  }
});

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const filters = parseDealFilters(await searchParams);
  const data = filters ? await directory(dealFiltersQuery(filters)).catch(() => null) : null;
  if (!filters || !data) return { title: "Page not found" };
  const { path, noindex } = dealsCanonical(filters);
  const meta = directoryMetadata({
    title: dealsDirectoryTitle(data.store, data.category, filters.page),
    description: dealsDirectoryDescription(data.total),
    canonicalPath: path,
    noindex,
    indexable: SITE.indexable,
    siteUrl: SITE.url,
    defaultOpenGraph,
  });
  // Only the unfiltered first page takes the SEO settings of "Deals" (Phase 8E, D-081).
  return !noindex && path === "/deals/" ? applyPageSeo(meta, await getPageSeo("deals")) : meta;
}

/** /deals/ (MASTER_PROMPT §9, Phase 6): hottest and latest live deals with filters, sorting and pagination. */
export default function DealsRoute({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DirectoryLoading />}>
      <DealsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DealsContent({ searchParams }: { searchParams: SearchParams }) {
  const filters = parseDealFilters(await searchParams);
  if (!filters) notFound();
  const data = await directory(dealFiltersQuery(filters));
  if (!data) notFound();
  const jsonLd =
    SITE.indexable && SITE.url && !dealsCanonical(filters).noindex
      ? [
          breadcrumbJsonLd(
            [
              { name: "Home", path: "/" },
              { name: "Deals", path: "/deals/" },
            ],
            SITE.url,
          ),
          dealItemListJsonLd(dealsDirectoryTitle(null, null, filters.page), data.deals, SITE.url, (filters.page - 1) * DEALS_PAGE_SIZE),
        ]
      : [];
  return (
    <>
      {jsonLd.map((d) => (
        // jsonLdString() escapes "<", so the content cannot close the script element.
        // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
        <script key={(d as { "@type": string })["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(d) }} />
      ))}
      <DealsDirectory data={data} nav={NAV} links={productionDealsLinks} />
    </>
  );
}
