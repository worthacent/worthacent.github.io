import type { Metadata } from "next";
import { connection } from "next/server";
import { cache } from "react";
import { defaultOpenGraph } from "@/config/brand";
import type { NavOptions } from "@/config/navigation";
import { SITE } from "@/config/site";
import { jsonLdString } from "@/features/home/jsonld";
import { getCachedAudiencePage } from "@/features/deal-pages/cached";
import { productionHolidayLinks } from "@/features/deal-pages/links";
import { audienceDescription, audiencePath, audienceTitle } from "@/features/deal-pages/seo";
import type { AudiencePageData } from "@/features/deal-pages/types";
import { breadcrumbJsonLd, directoryMetadata } from "@/features/directory/seo";
import { AUDIENCE_PAGES, type Audience } from "@/features/occasions/model";
import { safeErrorMessage } from "@/lib/errors";
import { AudiencePage } from "@/components/deals/holidays";
import { applyPageSeo, getPageSeo } from "@/features/seo/overrides";

/** Production: only routes that exist (D-032). */
const NAV: NavOptions = {};

/** Shared by /student-discounts/ and /military-discounts/ (§9, Phase 6). */
const audienceData = cache(async function audienceData(audience: Audience): Promise<AudiencePageData> {
  await connection();
  try {
    return await getCachedAudiencePage(audience);
  } catch (err) {
    console.error("[audience]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Discount page unavailable");
  }
});

export async function audienceMetadata(audience: Audience): Promise<Metadata> {
  const data = await audienceData(audience).catch(() => null);
  const count = data ? data.coupons.length + data.deals.length : 0;
  const meta = directoryMetadata({
    title: audienceTitle(audience),
    description: audienceDescription(audience, count),
    canonicalPath: audiencePath(audience),
    // Without live offers the page is thin: noindex until it lists some (D-069).
    noindex: count === 0,
    indexable: SITE.indexable,
    siteUrl: SITE.url,
    defaultOpenGraph,
  });
  return applyPageSeo(meta, await getPageSeo(audience === "student" ? "student-discounts" : "military-discounts"));
}

export async function AudienceRouteContent({ audience }: { audience: Audience }) {
  const data = await audienceData(audience);
  const jsonLd =
    SITE.indexable && SITE.url
      ? [
          breadcrumbJsonLd(
            [
              { name: "Home", path: "/" },
              { name: AUDIENCE_PAGES[audience].heading, path: audiencePath(audience) },
            ],
            SITE.url,
          ),
        ]
      : [];
  return (
    <>
      {jsonLd.map((d) => (
        // jsonLdString() escapes "<", so the content cannot close the script element.
        // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
        <script key={(d as { "@type": string })["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(d) }} />
      ))}
      <AudiencePage data={data} nav={NAV} links={productionHolidayLinks} />
    </>
  );
}
