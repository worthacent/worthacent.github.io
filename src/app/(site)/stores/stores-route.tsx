import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { defaultOpenGraph } from "@/config/brand";
import type { NavOptions } from "@/config/navigation";
import { SITE } from "@/config/site";
import { jsonLdString } from "@/features/home/jsonld";
import { getCachedStoresDirectory } from "@/features/directory/cached";
import { DIRECTORY_PAGE_SIZE, MAX_PAGE } from "@/features/directory/constants";
import { productionStoresLinks } from "@/features/directory/links";
import {
  breadcrumbJsonLd,
  directoryMetadata,
  pageSuffix,
  parsePageParam,
  storeItemListJsonLd,
  storesDirectoryDescription,
  storesDirectoryPath,
  storesDirectoryTitle,
} from "@/features/directory/seo";
import type { StoresDirectoryData } from "@/features/directory/types";
import { isValidSlug } from "@/lib/text";
import { safeErrorMessage } from "@/lib/errors";
import { applyPageSeo, getPageSeo } from "@/features/seo/overrides";
import { StoresDirectory } from "@/components/directory/stores-directory";

/** Production: only routes that exist (D-032). */
const NAV: NavOptions = {};

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type Input = { letter: string | null; category: string | null; page: number };

/** Strict URL parsing: an invalid ?page or ?category is "not found", never silently another page. */
function parseInput(letter: string | null, sp: Record<string, string | string[] | undefined>): Input | null {
  const page = parsePageParam(sp.page, MAX_PAGE);
  const raw = sp.category;
  const category = raw === undefined ? null : Array.isArray(raw) ? raw[0] : raw;
  if (page === null || (category !== null && !isValidSlug(category))) return null;
  return { letter, category, page };
}

/** Request-time data (D-052), shared by metadata and page. A database error goes to the error boundary. */
const directory = cache(async function directory(letter: string | null, category: string | null, page: number): Promise<StoresDirectoryData | null> {
  await connection();
  try {
    return await getCachedStoresDirectory(letter, category, page);
  } catch (err) {
    console.error("[stores]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Store directory unavailable");
  }
});

async function storesBaseMetadata(letter: string | null, searchParams: SearchParams): Promise<Metadata> {
  const input = parseInput(letter, await searchParams);
  const data = input ? await directory(input.letter, input.category, input.page).catch(() => null) : null;
  if (!input || !data) return { title: "Page not found" };
  return directoryMetadata({
    title: storesDirectoryTitle(letter, data.category, input.page),
    description: storesDirectoryDescription(letter, data.total),
    // A category-filtered view is canonical to the category page, which lists the same stores (D-066).
    canonicalPath: data.category ? `/category/${data.category.slug}/` : `${storesDirectoryPath(letter)}${pageSuffix(input.page)}`,
    noindex: data.category !== null,
    indexable: SITE.indexable,
    siteUrl: SITE.url,
    defaultOpenGraph,
  });
}

/** The unfiltered /stores/ first page also gets the SEO settings of "All stores" (Phase 8E, D-081). */
export async function storesMetadata(letter: string | null, searchParams: SearchParams): Promise<Metadata> {
  const sp = await searchParams;
  const meta = await storesBaseMetadata(letter, Promise.resolve(sp));
  const plain = letter === null && sp.category === undefined && (sp.page === undefined || sp.page === "1");
  return plain && meta.title !== "Page not found" ? applyPageSeo(meta, await getPageSeo("stores")) : meta;
}

export async function StoresRouteContent({ letter, searchParams }: { letter: string | null; searchParams: SearchParams }) {
  const input = parseInput(letter, await searchParams);
  if (!input) notFound();
  const data = await directory(input.letter, input.category, input.page);
  if (!data) notFound();
  const jsonLd =
    SITE.indexable && SITE.url && !data.category
      ? [
          breadcrumbJsonLd(
            [
              { name: "Home", path: "/" },
              { name: "Stores", path: "/stores/" },
              ...(letter ? [{ name: letter === "0-9" ? "#" : letter.toUpperCase(), path: storesDirectoryPath(letter) }] : []),
            ],
            SITE.url,
          ),
          storeItemListJsonLd(storesDirectoryTitle(letter, null, input.page), data.stores, SITE.url, (input.page - 1) * DIRECTORY_PAGE_SIZE),
        ]
      : [];
  return (
    <>
      {jsonLd.map((d) => (
        // jsonLdString() escapes "<", so the content cannot close the script element.
        // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
        <script key={(d as { "@type": string })["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(d) }} />
      ))}
      <StoresDirectory data={data} nav={NAV} links={productionStoresLinks(letter, data.category?.slug ?? null)} />
    </>
  );
}
