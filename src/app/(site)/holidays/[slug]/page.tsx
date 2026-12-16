import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { defaultOpenGraph } from "@/config/brand";
import type { NavOptions } from "@/config/navigation";
import { SITE } from "@/config/site";
import { jsonLdString } from "@/features/home/jsonld";
import { getCachedHolidayPage } from "@/features/deal-pages/cached";
import { productionHolidayLinks } from "@/features/deal-pages/links";
import { holidayDescription, holidayFaqJsonLd, holidayPath, holidayTitle } from "@/features/deal-pages/seo";
import type { HolidayPageData } from "@/features/deal-pages/types";
import { breadcrumbJsonLd, directoryMetadata } from "@/features/directory/seo";
import { isOccasionSlug } from "@/features/occasions/model";
import { safeErrorMessage } from "@/lib/errors";
import { HolidayPage } from "@/components/deals/holidays";
import { DirectoryLoading } from "@/components/directory/directory-loading";

/** Production: only routes that exist (D-032). */
const NAV: NavOptions = {};

type Params = Promise<{ slug: string }>;

const holiday = cache(async function holiday(slug: string): Promise<HolidayPageData | null> {
  if (!isOccasionSlug(slug)) return null;
  await connection();
  try {
    return await getCachedHolidayPage(slug);
  } catch (err) {
    console.error("[holiday]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Holiday page unavailable");
  }
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const data = await holiday(slug).catch(() => null);
  if (!data) return { title: "Page not found" };
  return directoryMetadata({
    title: holidayTitle(data.holiday),
    description: holidayDescription(data.holiday),
    canonicalPath: holidayPath(slug),
    // A holiday page without linked live offers is a thin page: noindex until it has some (D-069).
    noindex: data.coupons.length === 0 && data.deals.length === 0,
    indexable: SITE.indexable,
    siteUrl: SITE.url,
    defaultOpenGraph,
  });
}

/** /holidays/{slug}/ (MASTER_PROMPT §9, Phase 6): one of the calendar's holidays, events or seasons. */
export default function HolidayRoute({ params }: { params: Params }) {
  return (
    <Suspense fallback={<DirectoryLoading />}>
      <HolidayContent params={params} />
    </Suspense>
  );
}

async function HolidayContent({ params }: { params: Params }) {
  const { slug } = await params;
  const data = await holiday(slug);
  if (!data) notFound();
  const faq = holidayFaqJsonLd(data);
  const jsonLd =
    SITE.indexable && SITE.url
      ? [
          breadcrumbJsonLd(
            [
              { name: "Home", path: "/" },
              { name: "Holidays", path: "/holidays/" },
              { name: data.holiday.name, path: holidayPath(slug) },
            ],
            SITE.url,
          ),
          ...(faq ? [faq] : []),
        ]
      : [];
  return (
    <>
      {jsonLd.map((d) => (
        // jsonLdString() escapes "<", so the content cannot close the script element.
        // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
        <script key={(d as { "@type": string })["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(d) }} />
      ))}
      <HolidayPage data={data} nav={NAV} links={productionHolidayLinks} />
    </>
  );
}
