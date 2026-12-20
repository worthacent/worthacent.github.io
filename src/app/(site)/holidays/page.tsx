import type { Metadata } from "next";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { defaultOpenGraph } from "@/config/brand";
import { SITE } from "@/config/site";
import { jsonLdString } from "@/features/home/jsonld";
import { getCachedHolidayDirectory } from "@/features/deal-pages/cached";
import { productionHolidayLinks } from "@/features/deal-pages/links";
import { holidayPath } from "@/features/deal-pages/seo";
import type { HolidayDirectoryData } from "@/features/deal-pages/types";
import { breadcrumbJsonLd, directoryMetadata } from "@/features/directory/seo";
import { safeErrorMessage } from "@/lib/errors";
import { HolidayDirectory } from "@/components/deals/holidays";
import { DirectoryLoading } from "@/components/directory/directory-loading";
import { applyPageSeo, getPageSeo } from "@/features/seo/overrides";
import { HOLIDAYS_DESCRIPTION, HOLIDAYS_TITLE } from "@/features/seo/generated";

const TITLE = HOLIDAYS_TITLE;
const DESCRIPTION = HOLIDAYS_DESCRIPTION;

const directory = cache(async function directory(): Promise<HolidayDirectoryData> {
  await connection();
  try {
    return await getCachedHolidayDirectory();
  } catch (err) {
    console.error("[holidays]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Holidays unavailable");
  }
});

export async function generateMetadata(): Promise<Metadata> {
  const meta = directoryMetadata({ title: TITLE, description: DESCRIPTION, canonicalPath: "/holidays/", indexable: SITE.indexable, siteUrl: SITE.url, defaultOpenGraph });
  return applyPageSeo(meta, await getPageSeo("holidays"));
}

/** /holidays/ (MASTER_PROMPT §9, Phase 6). */
export default function HolidaysRoute() {
  return (
    <Suspense fallback={<DirectoryLoading />}>
      <HolidaysContent />
    </Suspense>
  );
}

async function HolidaysContent() {
  const data = await directory();
  const jsonLd =
    SITE.indexable && SITE.url
      ? [
          breadcrumbJsonLd(
            [
              { name: "Home", path: "/" },
              { name: "Holidays", path: "/holidays/" },
            ],
            SITE.url,
          ),
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: TITLE,
            numberOfItems: data.dated.length + data.seasons.length,
            itemListElement: [...data.dated, ...data.seasons].map((h, i) => ({ "@type": "ListItem", position: i + 1, name: h.name, url: `${SITE.url}${holidayPath(h.slug)}` })),
          },
        ]
      : [];
  return (
    <>
      {jsonLd.map((d) => (
        // jsonLdString() escapes "<", so the content cannot close the script element.
        // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
        <script key={(d as { "@type": string })["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(d) }} />
      ))}
      <HolidayDirectory data={data} links={productionHolidayLinks} />
    </>
  );
}
