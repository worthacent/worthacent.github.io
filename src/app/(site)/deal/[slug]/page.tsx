import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { defaultOpenGraph } from "@/config/brand";
import type { NavOptions } from "@/config/navigation";
import { SITE } from "@/config/site";
import { jsonLdString } from "@/features/home/jsonld";
import { getCachedDealPage } from "@/features/deal-pages/cached";
import { productionDealPageLinks } from "@/features/deal-pages/links";
import { dealDescription, dealPath, dealProductJsonLd, dealTitle } from "@/features/deal-pages/seo";
import type { DealPageData } from "@/features/deal-pages/types";
import { atRequestTime } from "@/features/deal-pages/view";
import { breadcrumbJsonLd, categoryPath, directoryMetadata } from "@/features/directory/seo";
import { isValidSlug } from "@/lib/text";
import { safeErrorMessage } from "@/lib/errors";
import { DealPage } from "@/components/deals/deal-page";
import { StorePageLoading } from "@/components/store/store-page-loading";

/** Production: only routes that exist (D-032). */
const NAV: NavOptions = {};

type Params = Promise<{ slug: string }>;

const dealView = cache(async function dealView(slug: string): Promise<DealPageData | null> {
  if (!isValidSlug(slug)) return null;
  await connection();
  try {
    const data = await getCachedDealPage(slug);
    return data ? atRequestTime(data, new Date()) : null;
  } catch (err) {
    console.error("[deal]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Deal unavailable");
  }
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const data = await dealView(slug).catch(() => null);
  if (!data) return { title: "Deal not found" };
  const image = data.deal.images[0];
  const meta = directoryMetadata({
    title: dealTitle(data),
    description: dealDescription(data),
    canonicalPath: dealPath(data.deal.slug),
    // An ended deal stays reachable for old links but is not indexed (D-069).
    noindex: data.deal.state === "expired",
    indexable: SITE.indexable,
    siteUrl: SITE.url,
    defaultOpenGraph,
  });
  return image ? { ...meta, openGraph: { ...meta.openGraph, images: [{ url: image.src, alt: image.alt }] } } : meta;
}

/**
 * /deal/{slug}/ (MASTER_PROMPT §9, Phase 6). A draft, a deal that has not
 * started, a deal of an unpublished store and an unknown slug are not found.
 */
export default function DealRoute({ params }: { params: Params }) {
  return (
    <Suspense fallback={<StorePageLoading />}>
      <DealContent params={params} />
    </Suspense>
  );
}

async function DealContent({ params }: { params: Params }) {
  const { slug } = await params;
  const data = await dealView(slug);
  if (!data) notFound();
  const category = data.categories[0];
  const jsonLd =
    SITE.indexable && SITE.url
      ? [
          breadcrumbJsonLd(
            [
              { name: "Home", path: "/" },
              { name: "Deals", path: "/deals/" },
              ...(category ? [{ name: category.name, path: categoryPath(category.slug, category.parent?.slug) }] : []),
              { name: data.deal.title, path: dealPath(data.deal.slug) },
            ],
            SITE.url,
          ),
          ...[dealProductJsonLd(data, SITE.url)].filter((d): d is object => d !== null),
        ]
      : [];
  return (
    <>
      {jsonLd.map((d) => (
        // jsonLdString() escapes "<", so the content cannot close the script element.
        // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
        <script key={(d as { "@type": string })["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(d) }} />
      ))}
      <DealPage data={data} nav={NAV} links={productionDealPageLinks(data.deal.publicId, data.store.slug)} />
    </>
  );
}
