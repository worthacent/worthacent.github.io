import type { Metadata } from "next";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { defaultOpenGraph } from "@/config/brand";
import { SITE } from "@/config/site";
import { jsonLdString } from "@/features/home/jsonld";
import { getCachedCategoryDirectory } from "@/features/directory/cached";
import { productionCategoryLinks } from "@/features/directory/links";
import { breadcrumbJsonLd, directoryMetadata } from "@/features/directory/seo";
import { safeErrorMessage } from "@/lib/errors";
import { CategoryDirectory } from "@/components/directory/category-directory";
import { DirectoryLoading } from "@/components/directory/directory-loading";

const directory = cache(async function directory() {
  await connection();
  try {
    return await getCachedCategoryDirectory();
  } catch (err) {
    console.error("[categories]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Category directory unavailable");
  }
});

export async function generateMetadata(): Promise<Metadata> {
  const data = await directory().catch(() => null);
  const n = data?.categories.length ?? 0;
  return directoryMetadata({
    title: "All Categories: Coupons & Promo Codes by Category",
    description: `Browse ${n} shopping ${n === 1 ? "category" : "categories"} on WorthACent and find stores, coupon codes and deals by what you are shopping for.`,
    canonicalPath: "/categories/",
    indexable: SITE.indexable,
    siteUrl: SITE.url,
    defaultOpenGraph,
  });
}

/** /categories/ (MASTER_PROMPT §16, Phase 5): every published category and subcategory, admin order. */
export default function CategoriesRoute() {
  return (
    <Suspense fallback={<DirectoryLoading label="Loading categories" />}>
      <CategoriesContent />
    </Suspense>
  );
}

async function CategoriesContent() {
  const data = await directory();
  const jsonLd = SITE.indexable && SITE.url ? [breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Categories", path: "/categories/" }], SITE.url)] : [];
  return (
    <>
      {jsonLd.map((d) => (
        // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
        <script key="breadcrumbs" type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(d) }} />
      ))}
      <CategoryDirectory data={data} links={productionCategoryLinks} />
    </>
  );
}
