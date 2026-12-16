import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { defaultOpenGraph } from "@/config/brand";
import type { NavOptions } from "@/config/navigation";
import { SITE } from "@/config/site";
import { jsonLdString } from "@/features/home/jsonld";
import { getCachedCategoryPage } from "@/features/directory/cached";
import { CATEGORY_PAGE_SIZE, MAX_PAGE } from "@/features/directory/constants";
import { productionCategoryPageLinks } from "@/features/directory/links";
import {
  breadcrumbJsonLd,
  categoryDescription,
  categoryPath,
  categoryTitle,
  directoryMetadata,
  pageSuffix,
  parsePageParam,
  storeItemListJsonLd,
} from "@/features/directory/seo";
import type { CategoryPageData } from "@/features/directory/types";
import { safeErrorMessage } from "@/lib/errors";
import { isValidSlug } from "@/lib/text";
import { CategoryPage } from "@/components/directory/category-page";

const NAV: NavOptions = {};

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const categoryData = cache(async function categoryData(slug: string, sub: string | null, page: number): Promise<CategoryPageData | null> {
  await connection();
  try {
    return await getCachedCategoryPage(slug, sub, page);
  } catch (err) {
    console.error("[category]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Category page unavailable");
  }
});

function parse(slug: string, sub: string | null, sp: Record<string, string | string[] | undefined>) {
  const page = parsePageParam(sp.page, MAX_PAGE);
  if (page === null || !isValidSlug(slug) || (sub !== null && !isValidSlug(sub))) return null;
  return page;
}

export async function categoryMetadata(slug: string, sub: string | null, searchParams: SearchParams): Promise<Metadata> {
  const page = parse(slug, sub, await searchParams);
  const data = page === null ? null : await categoryData(slug, sub, page).catch(() => null);
  if (page === null || !data) return { title: "Category not found" };
  return directoryMetadata({
    title: categoryTitle(data.category, page),
    description: categoryDescription(data.category, data.total),
    canonicalPath: `${categoryPath(data.category.slug, data.parent?.slug)}${pageSuffix(page)}`,
    indexable: SITE.indexable,
    siteUrl: SITE.url,
    defaultOpenGraph,
  });
}

/** /category/{slug}/ and /category/{slug}/{subcategory}/ (§16). Unknown or unpublished categories are not found (noindex). */
export async function CategoryRouteContent({ slug, sub, searchParams }: { slug: string; sub: string | null; searchParams: SearchParams }) {
  const page = parse(slug, sub, await searchParams);
  if (page === null) notFound();
  const data = await categoryData(slug, sub, page);
  if (!data) notFound();
  const jsonLd =
    SITE.indexable && SITE.url
      ? [
          breadcrumbJsonLd(
            [
              { name: "Home", path: "/" },
              { name: "Categories", path: "/categories/" },
              ...(data.parent ? [{ name: data.parent.name, path: categoryPath(data.parent.slug) }] : []),
              { name: data.category.name, path: categoryPath(data.category.slug, data.parent?.slug) },
            ],
            SITE.url,
          ),
          storeItemListJsonLd(`${data.category.name} stores`, data.stores, SITE.url, (page - 1) * CATEGORY_PAGE_SIZE),
        ]
      : [];
  return (
    <>
      {jsonLd.map((d) => (
        // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
        <script key={(d as { "@type": string })["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(d) }} />
      ))}
      <CategoryPage data={data} nav={NAV} links={productionCategoryPageLinks(slug, sub)} />
    </>
  );
}
