import type { ReactNode } from "react";
import Link from "next/link";
import { entityHref, isRouteShown, type NavOptions } from "@/config/navigation";
import { SITE } from "@/config/site";
import type { StoreSummary } from "@/features/home/types";
import { Container } from "@/components/ui/container";
import { MerchantLogo } from "@/components/ui/merchant-logo";
import { ShowMoreList } from "./show-more";

export const HOME_H1 = "Find Coupon Codes, Promo Codes & Shopping Deals";
export const HOME_INTRO = "Discover coupon codes, explore shopping deals, and check verification history before you shop.";

/**
 * Search-first hero (§8 Section 2, D-048). The H1, intro and tagline are
 * static server HTML (the LCP element; no hero image). `search`, `chips` and
 * `activity` are slots: production passes Suspense-wrapped data components,
 * the development preview passes the same components with fixtures.
 */
export function HomeHero({ search, chips, activity }: { search?: ReactNode; chips?: ReactNode; activity?: ReactNode }) {
  return (
    <section aria-labelledby="home-title" className="border-b border-border bg-linear-to-b from-brand-50 to-white">
      <Container className="grid grid-cols-1 gap-6 py-6 sm:py-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-10 lg:py-10">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold tracking-wide text-brand-700">{SITE.tagline}</p>
          <h1 id="home-title" className="mt-2 text-[1.75rem] leading-tight font-bold text-heading sm:text-[2.25rem] lg:text-[2.5rem]">
            {HOME_H1}
          </h1>
          <p className="mt-3 text-base text-muted-strong sm:text-lg">{HOME_INTRO}</p>
          {search ? <div className="mt-5">{search}</div> : null}
          {chips}
        </div>
        {activity}
      </Container>
    </section>
  );
}

/**
 * "Popular stores:" chips. Links once store pages exist (P3-2). Below 768px the first 4 are shown, with "Show more".
 * A chip shows the store's logo when it has one. `heading` lets the development reference preview avoid
 * claiming popularity it has no data for.
 */
export function PopularStoreChips({
  stores,
  nav,
  mobileInitial = 4,
  heading = "Popular stores:",
}: {
  stores: StoreSummary[];
  nav: NavOptions;
  mobileInitial?: number;
  heading?: string;
}) {
  const linked = isRouteShown("store", nav);
  const chip = "inline-flex min-h-9 items-center rounded-full border border-border bg-white px-3 text-sm text-heading";
  return (
    <div className="mt-4">
      <h2 className="text-sm font-medium text-muted-strong">{heading}</h2>
      <ShowMoreList
        noun="stores"
        initial={mobileInitial}
        className="mt-2 flex flex-wrap gap-2"
        itemClassName="max-w-full"
        buttonClassName="mt-2 w-auto"
        items={stores.map((s) => {
          const content = (
            <>
              {s.logoUrl ? <MerchantLogo name={s.name} src={s.logoUrl} size={22} className="-ml-1.5 rounded-full border-0" /> : null}
              <span className="truncate">{s.name}</span>
            </>
          );
          return {
            key: s.slug,
            node: linked ? (
              <Link href={entityHref("store", { slug: s.slug }, nav)} className={`${chip} max-w-full gap-2 hover:border-brand-700 hover:text-brand-700 max-lg:min-h-11`}>
                {content}
              </Link>
            ) : (
              <span className={`${chip} max-w-full gap-2`}>{content}</span>
            ),
          };
        })}
      />
    </div>
  );
}
