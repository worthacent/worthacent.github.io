import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import type { NavOptions } from "@/config/navigation";
import { dealFiltersQuery, parseDealFilters, DEFAULT_DEAL_FILTERS, type DealFilters } from "@/features/deal-pages/filters";
import { atRequestTime } from "@/features/deal-pages/view";
import type { HolidayLinks } from "@/components/deals/holidays";
import { AudiencePage, HolidayDirectory, HolidayPage } from "@/components/deals/holidays";
import { DealPage } from "@/components/deals/deal-page";
import { DealsDirectory } from "@/components/deals/deals-directory";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { EmptyState } from "@/components/ui/states";
import { Container } from "@/components/ui/container";
import { sampleAudiencePage, sampleDealPage, sampleDealsDirectory, sampleHolidayDirectory, sampleHolidayPage } from "./_preview/fixtures";

/**
 * DEVELOPMENT-ONLY DEALS, HOLIDAYS AND SPECIAL DISCOUNTS PREVIEW (Phase 6).
 * - `.dev.tsx` pages exist only under `next dev`; notFound() is a second layer.
 * - Renders the PRODUCTION components with FICTIONAL "Sample" stores, deals
 *   and coupons that never touch MongoDB; holiday dates are the real
 *   calculated calendar, offer counts on them are samples.
 * - `?view=deals|deal|holidays|holiday|student|military`; the deals view
 *   takes the production filters (store, category, price, discount, sort,
 *   page); `&slug=` for a holiday; `&expired=1` for an ended deal;
 *   `&state=empty` for the empty states.
 * - Every link stays inside the previews: deal cards open the sample deal
 *   page, Get Deal and Show Code open the store preview's redirect and
 *   reveal stand-ins, stores open the store preview.
 */
export const metadata: Metadata = { title: "Deals and holidays preview (development)", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const NAV: NavOptions = {};
const BASE = "/dev/deals/";
const VIEWS = ["deals", "deal", "holidays", "holiday", "student", "military"] as const;
type View = (typeof VIEWS)[number];

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const href = (params: Record<string, string | undefined>) => {
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
    .join("&");
  return qs ? `${BASE}?${qs}` : BASE;
};

export default function DealsPreview({ searchParams }: { searchParams: SearchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <Suspense fallback={null}>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

function NotFoundNote() {
  return (
    <Container className="py-12">
      <EmptyState title="Not found" description="Production returns the not-found page for this URL (an unknown filter value, store, category or page)." />
    </Container>
  );
}

async function Preview({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const view: View = (VIEWS as readonly string[]).includes(one(sp.view)) ? (one(sp.view) as View) : "deals";
  const empty = one(sp.state) === "empty";
  const state = empty ? "empty" : undefined;
  const now = new Date();
  const dealHref = () => href({ view: "deal" });
  const storeHref = () => "/dev/store/";
  const holidayLinks: HolidayLinks = {
    holidays: href({ view: "holidays", state }),
    holiday: (slug) => href({ view: "holiday", slug, state }),
    deals: href({ state }),
    stores: "/dev/directory/",
    store: storeHref,
    deal: dealHref,
  };

  let body: React.ReactNode;
  if (view === "deals") {
    // The preview's own parameters are not deal filters.
    const filters = parseDealFilters(Object.fromEntries(Object.entries(sp).filter(([k]) => k !== "view" && k !== "state")));
    const data = filters ? sampleDealsDirectory(now, filters, empty) : null;
    const viewHref = (f: DealFilters) => {
      const q = dealFiltersQuery(f);
      return `${BASE}${q}${state ? `${q ? "&" : "?"}state=empty` : ""}`;
    };
    body = data ? <DealsDirectory data={data} nav={NAV} links={{ view: viewHref, deal: dealHref }} /> : <NotFoundNote />;
  } else if (view === "deal") {
    const data = atRequestTime(sampleDealPage(now, one(sp.expired) === "1"), now);
    body = (
      <DealPage
        data={data}
        nav={NAV}
        links={{
          deals: BASE,
          getDeal: `/dev/store/out/?deal=${data.deal.publicId}`,
          store: storeHref,
          coupon: (offerId) => ({ revealHref: `/dev/store/?offer=SmplOffer001`, outHref: `/dev/store/out/?offer=${offerId}` }),
          category: () => "/dev/directory/?view=category",
          holiday: (slug) => href({ view: "holiday", slug }),
          deal: dealHref,
        }}
      />
    );
  } else if (view === "holidays") {
    body = <HolidayDirectory data={sampleHolidayDirectory(now, empty)} links={holidayLinks} />;
  } else if (view === "holiday") {
    const data = sampleHolidayPage(now, one(sp.slug) || "black-friday", empty);
    body = data ? <HolidayPage data={data} nav={NAV} links={holidayLinks} /> : <NotFoundNote />;
  } else {
    body = <AudiencePage data={sampleAudiencePage(now, view, empty)} nav={NAV} links={holidayLinks} />;
  }

  const tabs: [string, string][] = [
    ["All deals", BASE],
    ["Filtered", `${BASE}${dealFiltersQuery({ ...DEFAULT_DEAL_FILTERS, category: "sample-electronics", sort: "discount" })}`],
    ["Page 2", `${BASE}?page=2`],
    ["Deal", href({ view: "deal" })],
    ["Ended deal", href({ view: "deal", expired: "1" })],
    ["Holidays", href({ view: "holidays" })],
    ["Black Friday", href({ view: "holiday", slug: "black-friday" })],
    ["Student", href({ view: "student" })],
    ["Military", href({ view: "military" })],
    [empty ? "With samples" : "Empty state", empty ? href({ view: view === "deals" ? undefined : view }) : href({ view: view === "deals" ? undefined : view, state: "empty" })],
  ];
  return (
    <>
      <div role="note" className="bg-featured-bg px-4 py-2 text-center text-sm font-medium text-featured-fg">
        Development preview: fictional sample stores, deals, coupons and counts (not from the database). Holiday dates are real.{" "}
        {tabs.map(([label, to]) => (
          <Link key={label} href={to} className="mx-1 inline-flex min-h-11 items-center underline">
            {label}
          </Link>
        ))}
      </div>
      <SiteHeader sticky={false} />
      <main id="content" tabIndex={-1} className="flex-1 focus:outline-none">
        {body}
      </main>
      <SiteFooter />
    </>
  );
}
