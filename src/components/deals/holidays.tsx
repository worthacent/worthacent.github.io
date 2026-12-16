import Link from "next/link";
import { CalendarDays, GraduationCap, Medal, Tag } from "lucide-react";
import type { NavOptions } from "@/config/navigation";
import type { ShoppingDateKind } from "@/features/holidays/calendar";
import { AUDIENCE_PAGES } from "@/features/occasions/model";
import { holidayAnswer, longDate } from "@/features/deal-pages/seo";
import type { AudiencePageData, HolidayDirectoryData, HolidayPageData, HolidaySummary } from "@/features/deal-pages/types";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { EmptyState } from "@/components/ui/states";
import { CouponCard } from "@/components/home/coupon-card";
import { DealCard, type DealHref } from "@/components/home/deal-card";
import type { CouponCardData, DealCardData } from "@/features/home/types";

export type HolidayLinks = {
  holidays: string;
  holiday: (slug: string) => string;
  deals: string;
  stores: string;
  /** Previews: where store and deal links lead (production: the real pages). */
  store?: (slug: string) => string;
  deal?: DealHref;
};

const KIND_LABEL: Record<ShoppingDateKind, string> = {
  federal: "Federal holiday",
  observance: "Observance",
  "shopping-day": "Shopping event",
  season: "Shopping season",
};

/** "Fri, Nov 27, 2026" (always with the year: the directory spans two years). */
function shortDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(new Date(`${isoDate}T12:00:00Z`));
}

function HolidayCard({ h, href }: { h: HolidaySummary; href: string }) {
  return (
    <li>
      <Link href={href} className="flex h-full flex-col rounded-card border border-border bg-white p-4 hover:border-brand-700">
        <span className="text-xs font-medium text-muted-strong">{KIND_LABEL[h.kind]}</span>
        <span className="mt-1 text-base font-semibold text-heading">{h.name}</span>
        <span className="mt-1 text-sm text-muted-strong">
          {h.date ? <time dateTime={h.date}>{shortDate(h.date)}</time> : h.timing}
          {h.observed ? (
            <span className="block text-xs">
              Observed <time dateTime={h.observed}>{shortDate(h.observed)}</time>
            </span>
          ) : null}
        </span>
        <span className="mt-auto pt-3 text-sm font-medium text-brand-700">
          {h.offerCount > 0 ? `${h.offerCount} live ${h.offerCount === 1 ? "offer" : "offers"}` : "Date and shopping guide"}
        </span>
      </Link>
    </li>
  );
}

/** /holidays/ (Phase 6): every US holiday and shopping event of the calculated calendar, next date first. */
export function HolidayDirectory({ data, links }: { data: HolidayDirectoryData; links: HolidayLinks }) {
  return (
    <Container className="py-6 lg:py-8">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Holidays" }]} />
      <header className="mt-4">
        <h1 className="text-h1">Holiday and seasonal shopping calendar</h1>
        <p className="mt-2 max-w-3xl text-muted-strong">
          US holidays, shopping events and seasons in date order. Dates are calculated from each holiday&apos;s official rule. A holiday page lists offers only when our team has linked a live coupon or deal to it.
        </p>
      </header>
      <section aria-labelledby="holidays-upcoming" className="mt-8">
        <SectionHeading id="holidays-upcoming" title="Upcoming dates" />
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.dated.map((h) => (
            <HolidayCard key={h.slug} h={h} href={links.holiday(h.slug)} />
          ))}
        </ul>
      </section>
      {data.seasons.length > 0 ? (
        <section aria-labelledby="holidays-seasons" className="mt-10">
          <SectionHeading id="holidays-seasons" title="Shopping seasons" />
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {data.seasons.map((h) => (
              <HolidayCard key={h.slug} h={h} href={links.holiday(h.slug)} />
            ))}
          </ul>
        </section>
      ) : null}
    </Container>
  );
}

function OfferSections({
  idPrefix,
  coupons,
  deals,
  nav,
  links,
  couponTitle,
  dealTitle,
}: {
  idPrefix: string;
  coupons: CouponCardData[];
  deals: DealCardData[];
  nav: NavOptions;
  links: Pick<HolidayLinks, "store" | "deal">;
  couponTitle: string;
  dealTitle: string;
}) {
  return (
    <>
      {coupons.length > 0 ? (
        <section aria-labelledby={`${idPrefix}-coupons`} className="mt-8">
          <SectionHeading id={`${idPrefix}-coupons`} title={couponTitle} description="Each offer shows when it was last verified, or that it has not been verified." />
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {coupons.map((c) => (
              <li key={c.offerId}>
                <CouponCard coupon={c} nav={nav} {...(links.store ? { storeHrefFor: links.store } : {})} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {deals.length > 0 ? (
        <section aria-labelledby={`${idPrefix}-deals`} className="mt-8">
          <SectionHeading id={`${idPrefix}-deals`} title={dealTitle} />
          <ul className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
            {deals.map((d) => (
              <li key={d.id}>
                <DealCard deal={d} nav={nav} {...(links.deal ? { hrefFor: links.deal } : {})} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/**
 * /holidays/{slug}/ (Phase 6): the calculated dates with a direct answer to
 * "When is …?", the live offers staff linked to the occasion (never inferred,
 * and a linked offer never implies a holiday sale), and other upcoming dates.
 */
export function HolidayPage({ data, nav, links }: { data: HolidayPageData; nav: NavOptions; links: HolidayLinks }) {
  const h = data.holiday;
  const year = h.date?.slice(0, 4);
  const empty = data.coupons.length === 0 && data.deals.length === 0;
  return (
    <Container className="py-6 lg:py-8">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Holidays", href: links.holidays }, { label: h.name }]} />
      <header className="mt-4">
        <Badge tone="info" icon={<CalendarDays aria-hidden="true" className="size-3.5" />}>
          {KIND_LABEL[h.kind]}
        </Badge>
        <h1 className="mt-2 text-h1">
          {h.name}
          {year ? ` ${year}` : ""}
          {empty ? "" : ": coupons and deals"}
        </h1>
        {h.officialName ? <p className="mt-1 text-sm text-muted-strong">Official name: {h.officialName}</p> : null}
        <p className="mt-3 max-w-3xl text-lg text-body">{holidayAnswer(data)}</p>
      </header>

      {data.dates.some((d) => d.date) ? (
        <section aria-labelledby="holiday-dates" className="mt-6 max-w-3xl">
          <h2 id="holiday-dates" className="text-h3">
            Dates
          </h2>
          <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[6rem_1fr]">
            {data.dates.map((d) =>
              d.date ? (
                <div key={d.year} className="contents">
                  <dt className="font-semibold text-heading">{d.year}</dt>
                  <dd>
                    <time dateTime={d.date}>{longDate(d.date)}</time>
                    {d.observed ? (
                      <>
                        {" "}
                        (observed <time dateTime={d.observed}>{longDate(d.observed)}</time>)
                      </>
                    ) : null}
                  </dd>
                </div>
              ) : null,
            )}
          </dl>
        </section>
      ) : null}

      <OfferSections
        idPrefix="holiday"
        coupons={data.coupons}
        deals={data.deals}
        nav={nav}
        links={links}
        couponTitle={`Coupons for ${h.name}`}
        dealTitle={`Deals for ${h.name}`}
      />
      {empty ? (
        <div className="mt-8">
          <EmptyState
            icon={<Tag aria-hidden="true" className="size-6" />}
            title={`No ${h.name} offers yet`}
            description="Our team links coupons and deals to a holiday only when the merchant's own offer fits it. Meanwhile, browse all live deals and stores."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link href={links.deals} className={buttonClasses("secondary")}>
                  All deals
                </Link>
                <Link href={links.stores} className={buttonClasses("secondary")}>
                  All stores
                </Link>
              </div>
            }
          />
        </div>
      ) : null}

      {data.upcoming.length > 0 ? (
        <section aria-labelledby="holiday-upcoming" className="mt-10">
          <SectionHeading
            id="holiday-upcoming"
            title="Other upcoming dates"
            action={
              <Link href={links.holidays} className="inline-flex min-h-11 items-center text-sm font-medium text-brand-700 hover:underline">
                Full calendar
              </Link>
            }
          />
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.upcoming.map((u) => (
              <HolidayCard key={u.slug} h={u} href={links.holiday(u.slug)} />
            ))}
          </ul>
        </section>
      ) : null}
    </Container>
  );
}

/**
 * /student-discounts/ and /military-discounts/ (§9, Phase 6): live offers
 * staff marked for that audience from the merchant's own terms (never
 * inferred from free text). Eligibility is always the merchant's decision.
 */
export function AudiencePage({ data, nav, links }: { data: AudiencePageData; nav: NavOptions; links: HolidayLinks }) {
  const page = AUDIENCE_PAGES[data.audience];
  const Icon = data.audience === "student" ? GraduationCap : Medal;
  const empty = data.coupons.length === 0 && data.deals.length === 0;
  return (
    <Container className="py-6 lg:py-8">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: page.heading }]} />
      <header className="mt-4">
        <h1 className="inline-flex items-center gap-3 text-h1">
          <Icon aria-hidden="true" className="size-8 text-brand-700" />
          {page.heading}
        </h1>
        <p className="mt-2 max-w-3xl text-muted-strong">
          Coupons and deals for {page.who}, listed by our team from each merchant&apos;s own terms. Each merchant decides who qualifies and may ask you to confirm your eligibility, so check its terms before you buy.
        </p>
      </header>
      <OfferSections
        idPrefix="audience"
        coupons={data.coupons}
        deals={data.deals}
        nav={nav}
        links={links}
        couponTitle={`${page.label}: coupons`}
        dealTitle={`${page.label}: deals`}
      />
      {empty ? (
        <div className="mt-8">
          <EmptyState
            icon={<Icon aria-hidden="true" className="size-6" />}
            title={`No ${page.label.toLowerCase()} listed yet`}
            description={`We list an offer here only after our team has confirmed from the merchant's terms that it is for ${page.who}.`}
            action={
              <Link href={links.deals} className={buttonClasses("secondary")}>
                Browse all deals
              </Link>
            }
          />
        </div>
      ) : null}
    </Container>
  );
}
