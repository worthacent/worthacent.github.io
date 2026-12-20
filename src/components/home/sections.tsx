import { ClipboardCheck, FileCheck, Info, MessageCircle, RefreshCw, RotateCcw, Store } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { entityHref, DIRECTORY_LETTERS, isRouteShown, letterA11yLabel, letterLabel, routeHref, type NavOptions } from "@/config/navigation";
import { howWeVerifyContent, type VerificationTextRules } from "@/config/how-we-verify";
import type { HomeView } from "@/features/home/types";
import { cn } from "@/components/ui/cn";
import { Container } from "@/components/ui/container";
import { VerificationBadge } from "@/components/ui/verification-badge";
import { Carousel } from "./carousel";
import { CategoryTabs } from "./category-tabs";
import { CouponCard } from "./coupon-card";
import { DealCard, DealRow, type DealHref } from "./deal-card";
import { GuideCard } from "./guide-card";
import { ReviewCard } from "./review-card";
import { ShowMoreList } from "./show-more";
import { StatsBand } from "./stats-band";
import { StoreCard } from "./store-card";

/** One homepage band: h2 heading, optional "View all" link (only when the page exists). */
function Band({
  id,
  title,
  description,
  more,
  alt = false,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  more?: { href: string; label: string };
  alt?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-title`} className={cn("py-10 sm:py-12", alt && "bg-bg-alt")} data-home-section={id}>
      <Container>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id={`${id}-title`} className="text-h2 text-heading">
              {title}
            </h2>
            {description ? <p className={cn("mt-1 text-sm", alt ? "text-muted-strong" : "text-muted")}>{description}</p> : null}
          </div>
          {more ? (
            <Link href={more.href} className="inline-flex min-h-11 items-center text-sm font-medium text-brand-700 hover:underline">
              {more.label} <span aria-hidden="true">&nbsp;→</span>
            </Link>
          ) : null}
        </div>
        {children}
      </Container>
    </section>
  );
}

const STEP_ICONS = { team: ClipboardCheck, merchant: Store, evidence: FileCheck, freshness: RefreshCw, feedback: MessageCircle, recheck: RotateCcw } as const;

/** "How We Verify" (§8 Section 10). Text from config/how-we-verify.ts, built from the CURRENT verification rules. */
export function HowWeVerifySection({ nav, rules, draft = false }: { nav: NavOptions; rules: VerificationTextRules; draft?: boolean }) {
  const c = howWeVerifyContent(rules);
  return (
    <Band
      id="home-verify"
      title={c.title}
      more={isRouteShown("howWeVerify", nav) ? { href: routeHref("howWeVerify"), label: "Read our verification methodology" } : undefined}
    >
      {draft ? (
        <p role="note" className="mb-4 inline-block rounded-control bg-featured-bg px-3 py-1 text-sm font-medium text-featured-fg">
          Approved wording (D-060). Hidden in production until the verification processes it describes exist.
        </p>
      ) : null}
      <p className="max-w-3xl text-base text-muted-strong">{c.intro}</p>

      <h3 className="mt-6 text-base font-semibold text-heading">What each status means</h3>
      <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {c.statuses.map((st) => (
          <div key={st.key} className="rounded-card border border-border bg-white p-3">
            <dt>
              <VerificationBadge state={st.key} />
            </dt>
            <dd className="mt-2 text-sm text-muted-strong">{st.meaning}</dd>
          </div>
        ))}
      </dl>

      <h3 className="mt-8 text-base font-semibold text-heading">What counts as verification, and what does not</h3>
      <ul className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {c.steps.map((st) => {
          const Icon = STEP_ICONS[st.key];
          return (
            <li key={st.key} className="rounded-card border border-border bg-white p-4">
              <span className="flex size-10 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <h4 className="mt-3 text-base font-semibold text-heading">{st.title}</h4>
              <p className="mt-1 text-sm text-muted-strong">{st.text}</p>
            </li>
          );
        })}
      </ul>

      <div className="mt-6 flex max-w-3xl gap-3 rounded-card border border-border bg-bg-alt p-4">
        <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-strong" />
        <div>
          <h4 className="text-base font-semibold text-heading">{c.limits.title}</h4>
          <p className="mt-1 text-sm text-muted-strong">{c.limits.text}</p>
        </div>
      </div>
    </Band>
  );
}

/** Promotional banner (Phase 8D): a published media-library image, linking only to a page of this site. */
function PromoBanner({ banner }: { banner: NonNullable<HomeView["banner"]> }) {
  // Library images are already optimised WebP (sharp at upload), so the image optimiser is skipped.
  const img = (
    <Image src={banner.src} alt={banner.alt} width={banner.width} height={banner.height} unoptimized sizes="(min-width: 1280px) 1216px, 100vw" className="h-auto w-full rounded-card" />
  );
  return (
    <section aria-label="Promotion" className="pt-8 sm:pt-10" data-home-section="home-banner">
      <Container>
        {banner.href ? (
          <Link href={banner.href} className="block rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
            {img}
          </Link>
        ) : (
          img
        )}
      </Container>
    </section>
  );
}

function AzSection() {
  return (
    <Band id="home-az" title="Browse stores A–Z">
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2 lg:grid-cols-[repeat(27,minmax(0,1fr))] lg:gap-1.5">
        {DIRECTORY_LETTERS.map((l) => (
          <li key={l}>
            <Link
              href={routeHref("storesLetter", { letter: l })}
              aria-label={letterA11yLabel(l)}
              className="flex h-11 items-center justify-center rounded-control border border-border bg-white text-sm font-semibold text-heading hover:border-brand-700 hover:text-brand-700"
            >
              {letterLabel(l)}
            </Link>
          </li>
        ))}
      </ul>
    </Band>
  );
}

/** First items shown below 768px; the rest behind "Show more" (owner, Phase 3 review). */
export const MOBILE_INITIAL = { popularStores: 4, bestCoupons: 3, categoryStores: 4, latestDeals: 5 } as const;

const STORE_GRID = "grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4";

/**
 * Homepage sections 3 to 12 in the MASTER_PROMPT §8 order (P3-7). Renders only
 * what `selectHomeView()` decided to show. Production and the development
 * preview both render this component.
 */
export function HomeSections({
  view,
  nav,
  actionsAvailable = false,
  howWeVerifyDraft = false,
  dealHref,
  storeHrefFor,
}: {
  view: HomeView;
  nav: NavOptions;
  actionsAvailable?: boolean;
  howWeVerifyDraft?: boolean;
  /** Previews only: where deal and store links go, so they reach preview pages. */
  dealHref?: DealHref;
  storeHrefFor?: (slug: string) => string;
}) {
  const dealProps = dealHref ? { hrefFor: dealHref } : {};
  const storeProps = storeHrefFor ? { storeHrefFor } : {};
  const storesMore = isRouteShown("stores", nav) ? { href: routeHref("stores"), label: "View all stores" } : undefined;
  const dealsMore = isRouteShown("deals", nav) ? { href: routeHref("deals"), label: "View more deals" } : undefined;
  const latest = view.latestDeals;
  const sidebar = latest && (latest.featuredMerchants || latest.trendingDeals || latest.guides);

  return (
    <>
      {view.stats ? <StatsBand tiles={view.stats.tiles} asOf={view.stats.asOf} /> : null}

      {view.banner ? <PromoBanner banner={view.banner} /> : null}

      {view.popularStores ? (
        <Band id="home-stores" title="Popular verified stores" description="Stores with at least one currently verified coupon." more={storesMore}>
          <ShowMoreList
            noun="stores"
            initial={MOBILE_INITIAL.popularStores}
            className={STORE_GRID}
            items={view.popularStores.map((s) => ({ key: s.id, node: <StoreCard store={s} nav={nav} /> }))}
          />
        </Band>
      ) : null}

      {view.bestCoupons ? (
        <Band id="home-coupons" title="Today's best coupons" description="Recently verified offers. Percent and dollar discounts are never ranked against each other." alt>
          <ShowMoreList
            noun="coupons"
            initial={MOBILE_INITIAL.bestCoupons}
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
            items={view.bestCoupons.map((c) => ({ key: c.offerId, node: <CouponCard coupon={c} nav={nav} actionsAvailable={actionsAvailable} {...storeProps} /> }))}
          />
        </Band>
      ) : null}

      {view.categories ? (
        <Band id="home-categories" title="Stores by category">
          <CategoryTabs
            label="Store categories"
            tabs={view.categories.map((c) => ({ id: c.id, name: c.name }))}
            panels={view.categories.map((c) => (
              <div key={c.id}>
                <ShowMoreList
                  noun={`${c.name} stores`}
                  initial={MOBILE_INITIAL.categoryStores}
                  className={STORE_GRID}
                  items={c.stores.map((s) => ({ key: s.id, node: <StoreCard store={s} nav={nav} /> }))}
                />
                {isRouteShown("category", nav) ? (
                  <Link href={entityHref("category", { slug: c.slug }, nav)} className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 hover:underline">
                    All {c.name} stores <span aria-hidden="true">&nbsp;→</span>
                  </Link>
                ) : null}
              </div>
            ))}
          />
        </Band>
      ) : null}

      {view.hottestPicks ? (
        <Band id="home-picks" title="Today's hottest picks" description="Product deals selected by our team." alt>
          <Carousel label="hottest picks" itemCount={view.hottestPicks.length}>
            {view.hottestPicks.map((d) => (
              <li key={d.id} className="w-[78%] shrink-0 snap-start sm:w-[45%] md:w-[31%] lg:w-[calc(25%-0.75rem)]">
                <DealCard deal={d} nav={nav} {...dealProps} />
              </li>
            ))}
          </Carousel>
        </Band>
      ) : null}

      {latest ? (
        <Band id="home-deals" title="Latest shopping deals" more={dealsMore}>
          <div className={cn("grid grid-cols-1 gap-8", sidebar && "lg:grid-cols-[minmax(0,1fr)_20rem]")}>
            <div>
              <ShowMoreList
                ordered
                noun="deals"
                initial={MOBILE_INITIAL.latestDeals}
                className="space-y-3"
                items={latest.feed.map((d) => ({ key: d.id, node: <DealRow deal={d} nav={nav} {...dealProps} /> }))}
              />
            </div>
            {sidebar ? (
              <aside aria-label="More from WorthACent" className="space-y-6">
                {latest.featuredMerchants ? (
                  <div className="rounded-card border border-border bg-white p-4">
                    <h3 className="text-base font-semibold text-heading">Featured merchants</h3>
                    <ul className="mt-2 divide-y divide-border">
                      {latest.featuredMerchants.map((s) => {
                        const linked = isRouteShown("store", nav);
                        const row = (
                          <>
                            <span className="truncate font-medium text-heading">{s.name}</span>
                            <span className="shrink-0 text-xs text-muted">
                              {s.activeCoupons} {s.activeCoupons === 1 ? "code" : "codes"}
                            </span>
                          </>
                        );
                        return (
                          <li key={s.id}>
                            {linked ? (
                              <Link href={entityHref("store", { slug: s.slug }, nav)} className="flex min-h-11 items-center justify-between gap-2 text-sm hover:text-brand-700">
                                {row}
                              </Link>
                            ) : (
                              <p className="flex min-h-11 items-center justify-between gap-2 text-sm">{row}</p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
                {latest.trendingDeals ? (
                  <div className="rounded-card border border-border bg-white p-4">
                    <h3 className="text-base font-semibold text-heading">Trending deals</h3>
                    <p className="text-xs text-muted">Most clicked this week</p>
                    <ol className="mt-2 space-y-2">
                      {latest.trendingDeals.map((d, i) => (
                        <li key={d.id} className="flex gap-2 text-sm">
                          <span className="font-semibold text-brand-700 tabular-nums">{i + 1}.</span>
                          <span className="min-w-0">
                            <span className="line-clamp-2 text-heading">{d.title}</span>
                            <span className="text-xs text-muted">{d.store.name}</span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : null}
                {latest.guides ? (
                  <div className="rounded-card border border-border bg-white p-4">
                    <h3 className="text-base font-semibold text-heading">Popular guides</h3>
                    <ul className="mt-2 space-y-3">
                      {latest.guides.slice(0, 4).map((g) => (
                        <li key={g.id}>
                          <GuideCard guide={g} nav={nav} compact />
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </aside>
            ) : null}
          </div>
        </Band>
      ) : null}

      {view.reviews ? (
        <Band id="home-reviews" title="Community reviews" description="Approved reviews from shoppers." alt>
          <Carousel label="reviews" itemCount={view.reviews.length}>
            {view.reviews.map((r) => (
              <li key={r.id} className="w-[85%] shrink-0 snap-start sm:w-[48%] lg:w-[calc(33.333%-0.7rem)]">
                <ReviewCard review={r} nav={nav} />
              </li>
            ))}
          </Carousel>
        </Band>
      ) : null}

      {view.howWeVerify ? <HowWeVerifySection nav={nav} rules={view.howWeVerify} draft={howWeVerifyDraft} /> : null}

      {view.guides ? (
        <Band
          id="home-guides"
          title="Shopping guides and research"
          more={isRouteShown("blog", nav) ? { href: routeHref("blog"), label: "All articles" } : undefined}
          alt
        >
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {view.guides.slice(0, 3).map((g) => (
              <li key={g.id}>
                <GuideCard guide={g} nav={nav} />
              </li>
            ))}
          </ul>
        </Band>
      ) : null}

      {view.azDirectory ? <AzSection /> : null}
    </>
  );
}
