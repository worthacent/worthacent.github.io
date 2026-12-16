import { ExternalLink, Star } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { entityHref, isRouteShown, routeHref, type NavOptions } from "@/config/navigation";
import { SaveButton } from "@/components/community/save-button";
import type { StorePageView } from "@/features/store-page/types";
import { amountLabelClient } from "@/features/store-page/format";
import { categoryPath as categoryHref } from "@/features/directory/seo";
import { formatDate } from "@/lib/format";
import { AnchorTabs } from "@/components/ui/anchor-tabs";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { MerchantLogo } from "@/components/ui/merchant-logo";
import { cn } from "@/components/ui/cn";
import { OfferBrowser } from "./offer-browser";
import { OfferCard } from "./offer-card";

const date = (iso: string) => formatDate(new Date(iso));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "WorthACent may earn a commission…": the approved footer sentence (D-036, D-060), repeated at the top of store pages. */
export const AFFILIATE_NOTICE = "WorthACent may earn a commission when you buy through links on this site.";

function SidebarBlock({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn("rounded-card border border-border bg-white p-4", className)}>
      <h2 className="text-sm font-semibold tracking-wide text-heading uppercase">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/**
 * Individual store coupon page (MASTER_PROMPT §10). Server component; the
 * interactive parts (filters, Show Code, Get Deal, reveal) are client islands.
 * `reveal` is the `?offer=` modal or notice, rendered by the route.
 */
export function StorePage({
  view,
  nav,
  reveal,
  relatedHref,
}: {
  view: StorePageView;
  nav: NavOptions;
  reveal?: ReactNode;
  /** Development preview only: where the sample related stores link to. */
  relatedHref?: (slug: string) => string;
}) {
  const { store, stats } = view;
  const name = store.name;
  const primary = view.categories[0];
  // Category pages exist from Phase 5 (D-066); the preview passes includePlanned.
  const categoryLinked = isRouteShown("category", nav) && isRouteShown("subcategory", nav);
  const crumbs = [
    { label: "Home", href: "/" },
    ...(primary?.parent ? [{ label: primary.parent.name, ...(categoryLinked ? { href: categoryHref(primary.parent.slug) } : {}) }] : []),
    ...(primary ? [{ label: primary.name, ...(categoryLinked ? { href: categoryHref(primary.slug, primary.parent?.slug) } : {}) }] : []),
    { label: name },
  ];
  const hasOffers = stats.active > 0;
  const tabs = [
    ...(hasOffers ? [{ id: "coupons", label: "Coupons" }] : []),
    ...(view.codelessOffers.length + view.deals.length > 0 ? [{ id: "deals", label: "Deals" }] : []),
    ...(view.activity.length > 0 ? [{ id: "activity", label: "Activity" }] : []),
    { id: "how-to-use", label: "How to use" },
    { id: "about", label: `About ${name}` },
    { id: "faq", label: "FAQ" },
  ];
  const storeLinked = isRouteShown("store", nav);

  return (
    <Container className="py-6 lg:py-8">
      <p className="mb-4 rounded-control bg-bg-alt px-3 py-2 text-xs text-muted-strong">{AFFILIATE_NOTICE}</p>
      <Breadcrumbs items={crumbs} />

      <div className="mt-5 grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-8">
        {/* Merchant card: first on mobile, top of the left sidebar on desktop. */}
        <section aria-label={`${name} store information`} className="rounded-card border border-border bg-white p-4 lg:col-start-1 lg:row-start-1 lg:self-start">
          <div className="flex items-center gap-3 lg:flex-col lg:items-stretch">
            <MerchantLogo name={name} src={store.logoUrl} size={64} wide className="max-lg:w-16" />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold text-heading">{name}</p>
              {store.rating ? (
                <p className="flex items-center gap-1 text-sm text-muted-strong">
                  <Star aria-hidden="true" className="size-4 fill-featured text-featured" />
                  {store.rating.average.toFixed(1)} out of 5 ({plural(store.rating.count, "review")})
                </p>
              ) : null}
              {store.domain ? <p className="truncate text-sm text-muted-strong">{store.domain}</p> : null}
            </div>
          </div>
          <a
            href={view.visitHref}
            target="_blank"
            rel="nofollow sponsored noopener"
            className={buttonClasses("primary", "md", "mt-4 w-full")}
            data-visit-store=""
          >
            Visit {name} <ExternalLink aria-hidden="true" className="size-4" />
          </a>
          <div className="mt-3 flex flex-wrap items-start gap-2">
            <SaveButton kind="store" id={store.slug} label={name} />
            {isRouteShown("submitReview", nav) ? (
              <Link href={nav.includePlanned ? "/submit-review/" : `/submit-review/?store=${store.slug}`} className={buttonClasses("ghost", "md")}>
                Write a review
              </Link>
            ) : null}
          </div>
          {store.rating && isRouteShown("storeReviews", nav) ? (
            <Link href={entityHref("storeReviews", { slug: store.slug }, nav)} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 underline underline-offset-2">
              Read {plural(store.rating.count, "review")}
            </Link>
          ) : null}
        </section>

        <div className="min-w-0 space-y-8 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <header>
            <h1 className="text-h1 text-heading">{view.h1}</h1>
            <p className="mt-3 max-w-3xl text-body text-muted-strong" data-direct-answer="">
              {view.answer}
            </p>
            {stats.lastUpdated ? (
              <p className="mt-2 text-sm text-muted">
                Offers last updated <time dateTime={stats.lastUpdated}>{date(stats.lastUpdated)}</time>
              </p>
            ) : null}
          </header>

          {reveal}

          <AnchorTabs items={tabs} label={`${name} page sections`} />

          {hasOffers ? (
            <div id="coupons" className="scroll-mt-24 space-y-8">
              {view.best ? (
                <section aria-labelledby="best-offer-title" className="rounded-card bg-brand-50 p-3 sm:p-4">
                  <h2 id="best-offer-title" className="mb-3 text-sm font-semibold tracking-wide text-brand-800 uppercase">
                    Today&apos;s best {name} offer
                  </h2>
                  <OfferCard offer={view.best} storeName={name} highlight />
                </section>
              ) : null}
              <OfferBrowser storeName={name} verified={view.verified} other={view.other} codeless={view.codelessOffers} deals={view.deals} />
            </div>
          ) : (
            <section aria-labelledby="no-offers-title" className="rounded-card border border-border bg-bg-alt p-5">
              <h2 id="no-offers-title" className="text-h3 text-heading">
                No active {name} offers right now
              </h2>
              <p className="mt-2 text-sm text-muted-strong">
                We have not published a {name} coupon code or deal that is currently active. You can still visit {store.domain ?? name} with the button on this page.
              </p>
            </section>
          )}

          {view.expired.length > 0 ? (
            <section aria-labelledby="expired-title">
              <h2 id="expired-title" className="text-h3 text-heading">
                Recently expired {name} offers
              </h2>
              <p className="mt-1 text-sm text-muted-strong">These offers have ended and are shown for reference only. They cannot be used.</p>
              <ul className="mt-3 space-y-3">
                {view.expired.map((o) => (
                  <li key={o.offerId}>
                    <OfferCard offer={o} storeName={name} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {view.activity.length > 0 ? (
            <section id="activity" aria-labelledby="activity-title" className="scroll-mt-24">
              <h2 id="activity-title" className="text-h3 text-heading">
                Recent {name} coupon checks
              </h2>
              <p className="mt-1 text-sm text-muted-strong">Trusted verification records only. Shopper feedback is not listed here.</p>
              <ol className="mt-3 divide-y divide-border rounded-card border border-border bg-white">
                {view.activity.map((a) => (
                  <li key={a.key} className="flex flex-col gap-1 p-3 text-sm sm:flex-row sm:items-center sm:gap-4">
                    <time dateTime={a.at} className="shrink-0 text-muted sm:w-28">
                      {date(a.at)}
                    </time>
                    <span className={a.positive ? "text-success-fg" : "text-danger-fg"}>{a.text}</span>
                    <span className="min-w-0 truncate text-heading">{a.offerTitle}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          <section id="how-to-use" aria-labelledby="how-to-use-title" className="scroll-mt-24">
            <h2 id="how-to-use-title" className="text-h3 text-heading">
              How to use {name} coupon codes
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-body text-muted-strong">
              <li>Choose an offer and check its conditions, such as a minimum order or eligible products.</li>
              <li>
                Click Show Code. The code opens in a new WorthACent tab, and {store.domain ?? name} opens in this tab. If your browser blocks the new
                tab, the code opens on this page instead.
              </li>
              <li>Click Copy to copy the code. Nothing is copied until you click it.</li>
              <li>At checkout, enter the code in the promo code box and check that the discount appears before you pay.</li>
              <li>Offers marked Get Deal need no code: the discount applies on the merchant&apos;s page that opens.</li>
            </ol>
          </section>

          <section id="about" aria-labelledby="about-title" className="scroll-mt-24">
            <h2 id="about-title" className="text-h3 text-heading">
              About {name}
            </h2>
            {store.description ? <p className="mt-3 max-w-3xl text-body text-muted-strong">{store.description}</p> : null}
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              {store.domain ? (
                <div>
                  <dt className="font-medium text-heading">Official website</dt>
                  <dd>
                    <a href={view.visitHref} target="_blank" rel="nofollow sponsored noopener" className="inline-flex min-h-11 items-center text-brand-700 underline-offset-2 hover:underline">
                      {store.domain}
                    </a>
                  </dd>
                </div>
              ) : null}
              {view.categories.length > 0 ? (
                <div>
                  <dt className="font-medium text-heading">Categories</dt>
                  <dd className="text-muted-strong">
                    {categoryLinked ? (
                      <ul className="flex flex-wrap gap-x-3">
                        {view.categories.map((c) => (
                          <li key={`${c.parent?.slug ?? ""}/${c.slug}`}>
                            <Link href={categoryHref(c.slug, c.parent?.slug)} className="inline-flex min-h-11 items-center text-brand-700 underline-offset-2 hover:underline">
                              {c.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      view.categories.map((c) => c.name).join(", ")
                    )}
                  </dd>
                </div>
              ) : null}
            </dl>
            {store.policies ? (
              <div className="mt-4">
                <h3 className="text-base font-semibold text-heading">Shipping, returns and payment</h3>
                <p className="text-xs text-muted">Checked against {name}&apos;s website on {date(store.policies.verifiedAt)}.</p>
                <dl className="mt-2 space-y-2 text-sm">
                  {(["shipping", "returns", "payment"] as const).map((k) =>
                    store.policies?.[k] ? (
                      <div key={k}>
                        <dt className="font-medium text-heading capitalize">{k}</dt>
                        <dd className="text-muted-strong">{store.policies[k]}</dd>
                      </div>
                    ) : null,
                  )}
                </dl>
              </div>
            ) : null}
          </section>

          <section id="faq" aria-labelledby="faq-title" className="scroll-mt-24">
            <h2 id="faq-title" className="text-h3 text-heading">
              {name} coupon FAQ
            </h2>
            <div className="mt-3 space-y-4">
              {view.faqs.map((f) => (
                <div key={f.question}>
                  <h3 className="text-base font-semibold text-heading">{f.question}</h3>
                  <p className="mt-1 text-body text-muted-strong">{f.answer}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside aria-label={`More about ${name}`} className="space-y-4 lg:col-start-1 lg:row-start-2 lg:self-start">
          {hasOffers ? (
            <SidebarBlock title="Offers at a glance">
              <dl className="space-y-2 text-sm">
                {(
                  [
                    ["Active offers", String(stats.active)],
                    ["Coupon codes", String(stats.codes)],
                    ["Deals", String(stats.deals)],
                    [`Verified (last ${plural(view.rules.staleAfterDays, "day")})`, String(stats.verified)],
                    ...(stats.bestPercent !== undefined ? [["Best verified % off", `${stats.bestPercent}% off`]] : []),
                    ...(stats.bestAmount ? [["Best verified $ off", `${amountLabelClient(stats.bestAmount)} off`]] : []),
                    ...(stats.lastUpdated ? [["Last updated", date(stats.lastUpdated)]] : []),
                  ] as [string, string][]
                ).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="text-muted-strong">{k}</dt>
                    <dd className="font-semibold text-heading">{v}</dd>
                  </div>
                ))}
              </dl>
            </SidebarBlock>
          ) : null}
          {view.topOffers.length > 0 ? (
            <SidebarBlock title={`Top ${name} offers`}>
              <ul className="text-sm">
                {view.topOffers.map((o) => (
                  <li key={o.offerId}>
                    <a href={`#offer-${o.offerId}`} className="flex min-h-11 items-center text-brand-700 underline-offset-2 hover:underline">
                      {o.label}
                    </a>
                  </li>
                ))}
              </ul>
            </SidebarBlock>
          ) : null}
          {view.related.length > 0 ? (
            <SidebarBlock title="Related stores">
              <ul className="space-y-1">
                {view.related.map((s) => (
                  <li key={s.slug}>
                    {storeLinked ? (
                      <Link href={relatedHref ? relatedHref(s.slug) : routeHref("store", { slug: s.slug })} className="flex min-h-11 items-center gap-3 rounded-control text-sm text-heading hover:text-brand-700">
                        <MerchantLogo name={s.name} src={s.logoUrl} size={32} />
                        <span className="min-w-0 flex-1 truncate">{s.name}</span>
                        {s.activeOffers > 0 ? <span className="text-xs text-muted">{plural(s.activeOffers, "offer")}</span> : null}
                      </Link>
                    ) : (
                      <span className="flex min-h-11 items-center gap-3 text-sm text-heading">
                        <MerchantLogo name={s.name} src={s.logoUrl} size={32} />
                        {s.name}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </SidebarBlock>
          ) : null}
        </aside>
      </div>
    </Container>
  );
}
