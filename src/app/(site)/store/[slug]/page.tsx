import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { defaultOpenGraph } from "@/config/brand";
import type { NavOptions } from "@/config/navigation";
import { SITE } from "@/config/site";
import { jsonLdString } from "@/features/home/jsonld";
import { getCachedStorePage } from "@/features/store-page/cached";
import { loadRevealOffer } from "@/features/store-page/reveal";
import { storeJsonLd, storeMetadata } from "@/features/store-page/seo";
import type { StorePageView } from "@/features/store-page/types";
import { productionStoreLinks, selectStorePageView } from "@/features/store-page/view";
import { getDb } from "@/lib/db/client";
import { safeErrorMessage } from "@/lib/errors";
import { formatMonthYear } from "@/lib/format";
import { Alert } from "@/components/ui/alert";
import { RevealDialog } from "@/components/store/reveal-dialog";
import { StorePage } from "@/components/store/store-page";
import { StorePageLoading } from "@/components/store/store-page-loading";

/** Production: only routes that exist (D-032). */
const NAV: NavOptions = {};

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * Request-time store view. `connection()` keeps database reads out of the
 * build (D-052); the records come from the 'use cache' entry and expired
 * offers are removed at request time. React cache() shares one result between
 * the metadata and the page. A database error goes to the error boundary.
 */
const storeView = cache(async function storeView(slug: string): Promise<StorePageView | null> {
  await connection();
  try {
    const data = await getCachedStorePage(slug);
    return data ? selectStorePageView(data, { now: new Date(), links: productionStoreLinks(data.store) }) : null;
  } catch (err) {
    console.error("[store]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Store page unavailable");
  }
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const view = await storeView(slug).catch(() => null);
  if (!view) return { title: "Store not found" };
  return storeMetadata(view, { monthYear: formatMonthYear(new Date()), indexable: SITE.indexable, siteUrl: SITE.url, defaultOpenGraph });
}

/**
 * /store/{slug}/ (MASTER_PROMPT §10, Phase 4). `?offer={offerId}` opens the
 * reveal modal for that offer (§12); its canonical is the clean store URL.
 * Unknown or unpublished stores render the not-found page with noindex.
 */
export default function StoreRoute({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StorePageLoading />}>
      <StoreContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function StoreContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { slug } = await params;
  const view = await storeView(slug);
  if (!view) notFound();
  const jsonLd = SITE.indexable && SITE.url ? storeJsonLd(view, SITE.url) : [];
  return (
    <>
      {jsonLd.map((d) => (
        // JSON-LD must be inline. jsonLdString() escapes "<", so the content cannot close the script element.
        // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
        <script key={(d as { "@type": string })["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(d) }} />
      ))}
      <StorePage
        view={view}
        nav={NAV}
        reveal={
          <Suspense fallback={null}>
            <Reveal slug={slug} searchParams={searchParams} store={view.store} />
          </Suspense>
        }
      />
    </>
  );
}

async function Reveal({ slug, searchParams, store }: { slug: string; searchParams: SearchParams; store: StorePageView["store"] }) {
  const raw = (await searchParams).offer;
  if (raw === undefined) return null;
  const offerId = Array.isArray(raw) ? raw[0] : raw;
  let offer;
  try {
    offer = await loadRevealOffer(await getDb(), slug, offerId);
  } catch (err) {
    console.error("[reveal]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    return (
      <Alert tone="error" title="This offer could not be opened">
        Please try again in a moment.
      </Alert>
    );
  }
  if (!offer) {
    return (
      <Alert tone="warning" title="This offer is no longer available">
        It may have ended or been removed. The current {store.name} offers are listed below.
      </Alert>
    );
  }
  return <RevealDialog offer={offer} store={store} closeHref={`/store/${slug}/`} />;
}
