import Link from "next/link";
import { CalendarClock, ExternalLink, Store, TicketPercent } from "lucide-react";
import type { NavOptions } from "@/config/navigation";
import type { DealPageData } from "@/features/deal-pages/types";
import { formatDate, formatMoney } from "@/lib/format";
import { Alert } from "@/components/ui/alert";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { MerchantLogo } from "@/components/ui/merchant-logo";
import { SectionHeading } from "@/components/ui/section-heading";
import { VerificationBadge } from "@/components/ui/verification-badge";
import { DealCard, DealLabels, DealPrice, type DealHref } from "@/components/home/deal-card";
import { ProductVisual } from "@/components/home/product-visual";
import { RelativeTime } from "@/components/home/relative-time";
import { StoreGrid } from "@/components/directory/directory-store-card";
import { GetDealLink, ShowCodeLink } from "@/components/store/offer-links";
import { SaveButton } from "@/components/community/save-button";
import { AFFILIATE_NOTICE } from "@/components/store/store-page";

export type DealPageLinks = {
  deals: string;
  /** The merchant click-out for THIS deal (production: /out/d/{id}/). */
  getDeal: string;
  store: (slug: string) => string;
  /** Reveal and click-out of the attached coupon. */
  coupon: (offerId: string) => { revealHref: string; outHref: string };
  category: (slug: string, parentSlug?: string) => string;
  holiday: (slug: string) => string;
  /** Previews: where related deal cards lead. */
  deal?: DealHref;
};

/**
 * /deal/{slug}/ (Phase 6, §9). Everything shown comes from the stored deal:
 * prices as listed, the percentage and the amount off only when calculated
 * from both prices. A deal that has ended keeps its page for old links, says
 * so first, and has no Get Deal button.
 */
export function DealPage({ data, nav, links }: { data: DealPageData; nav: NavOptions; links: DealPageLinks }) {
  const { deal, store, coupon } = data;
  const expired = deal.state === "expired";
  const primaryCategory = data.categories[0];
  const crumbs = [
    { label: "Home", href: "/" },
    { label: "Deals", href: links.deals },
    ...(primaryCategory ? [{ label: primaryCategory.name, href: links.category(primaryCategory.slug, primaryCategory.parent?.slug) }] : []),
    { label: deal.title },
  ];
  const image = deal.images[0] ? { kind: "url" as const, ...deal.images[0] } : deal.image;
  const storeHref = links.store(store.slug);
  return (
    <Container className="py-6 lg:py-8">
      <Breadcrumbs items={crumbs} />
      <p className="mt-3 text-xs text-muted">{AFFILIATE_NOTICE}</p>

      <article className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
        <div>
          <ProductVisual image={image} sizes="(min-width: 1024px) 480px, 100vw" className="aspect-[4/3] rounded-card border border-border" />
        </div>
        <div className="min-w-0">
          {expired ? (
            <Alert tone="warning" title="This deal has ended" className="mb-4">
              The merchant&apos;s offer is no longer live. Current {store.name} offers and related deals are linked below.
            </Alert>
          ) : null}
          <DealLabels labels={deal.labels} />
          <Link href={storeHref} className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-strong hover:text-brand-700">
            <MerchantLogo name={store.name} src={store.logoUrl} size={28} />
            {store.name}
          </Link>
          <h1 className="mt-1 text-h1 leading-tight">{deal.title}</h1>
          {deal.productName && deal.productName !== deal.title ? <p className="mt-1 text-muted-strong">{deal.productName}</p> : null}

          <div className="mt-4">
            <DealPrice deal={deal} size="lg" />
            {deal.amountOffMinor !== undefined ? (
              <p className="mt-1 text-sm font-medium text-success-fg">
                {formatMoney(deal.amountOffMinor, deal.currency)} below the listed original price
              </p>
            ) : null}
            {deal.saleMinor === undefined ? <p className="text-sm text-muted-strong">See the price on the merchant&apos;s site.</p> : null}
          </div>

          <ul className="mt-4 space-y-1 text-sm text-muted-strong">
            <li>
              <RelativeTime iso={deal.publishedAt} prefix="Posted" />
            </li>
            {deal.expiresAt ? (
              <li className="inline-flex items-center gap-1.5">
                <CalendarClock aria-hidden="true" className="size-4" />
                {expired ? "Ended" : "Ends"} <time dateTime={deal.expiresAt}>{formatDate(new Date(deal.expiresAt))}</time>
              </li>
            ) : (
              <li>No end date listed by the merchant</li>
            )}
          </ul>

          {!expired ? (
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <GetDealLink href={links.getDeal} ariaLabel={`Get Deal: ${deal.title}, opens ${store.name} in a new tab`} className={buttonClasses("primary", "lg", "w-full sm:w-auto")}>
                Get Deal <ExternalLink aria-hidden="true" className="size-4" />
              </GetDealLink>
              <Link href={storeHref} className={buttonClasses("secondary", "lg", "h-auto min-h-12 w-full py-2 text-center whitespace-normal sm:w-auto")}>
                <Store aria-hidden="true" className="size-4" /> {store.name} coupons
              </Link>
              <SaveButton kind="deal" id={deal.publicId} label={deal.title} className="[&>button]:min-h-12 [&>button]:w-full sm:[&>button]:w-auto" />
            </div>
          ) : (
            <div className="mt-6">
              <Link href={storeHref} className={buttonClasses("primary", "lg", "h-auto min-h-12 w-full py-2 text-center whitespace-normal sm:w-auto")}>
                See current {store.name} offers
              </Link>
            </div>
          )}

          {coupon ? (
            <section aria-labelledby="deal-coupon" className="mt-6 rounded-card border border-border bg-bg-alt p-4">
              <h2 id="deal-coupon" className="inline-flex items-center gap-2 text-base font-semibold text-heading">
                <TicketPercent aria-hidden="true" className="size-5 text-brand-700" /> Use with this coupon
              </h2>
              <p className="mt-1 text-sm text-heading">{coupon.title}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <VerificationBadge state={coupon.verification} />
                {coupon.verification === "verified" && coupon.lastSuccessAt ? (
                  <span className="text-xs text-muted-strong">
                    <RelativeTime iso={coupon.lastSuccessAt} prefix="Checked" />
                  </span>
                ) : null}
              </div>
              <div className="mt-3">
                {coupon.hasCode ? (
                  <ShowCodeLink {...links.coupon(coupon.offerId)} ariaLabel={`Show code: ${coupon.title}, ${store.name}`} className={buttonClasses("outline", "md")}>
                    Show Code
                  </ShowCodeLink>
                ) : (
                  <GetDealLink href={links.coupon(coupon.offerId).outHref} ariaLabel={`Get offer: ${coupon.title}, ${store.name}`} className={buttonClasses("outline", "md")}>
                    Get Offer
                  </GetDealLink>
                )}
              </div>
            </section>
          ) : null}
        </div>
      </article>

      {deal.description || deal.reasons ? (
        <section aria-labelledby="deal-about" className="mt-10 max-w-3xl">
          <h2 id="deal-about" className="text-h2">
            About this deal
          </h2>
          {deal.description ? <p className="mt-3 whitespace-pre-line text-body">{deal.description}</p> : null}
          {deal.reasons ? (
            <>
              <h3 className="mt-5 text-h3">Why our team picked it</h3>
              <p className="mt-2 whitespace-pre-line text-body">{deal.reasons}</p>
            </>
          ) : null}
        </section>
      ) : null}

      <section aria-labelledby="deal-details" className="mt-10 max-w-3xl">
        <h2 id="deal-details" className="text-h2">
          Deal details
        </h2>
        <dl className="mt-3 grid items-center gap-x-6 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="font-semibold text-heading">Store</dt>
          <dd>
            <Link href={storeHref} className="inline-flex min-h-11 items-center text-brand-700 hover:underline">
              {store.name}
            </Link>
            {store.domain ? <span className="text-muted"> ({store.domain})</span> : null}
          </dd>
          {deal.saleMinor !== undefined ? (
            <>
              <dt className="font-semibold text-heading">Listed price</dt>
              <dd>{formatMoney(deal.saleMinor, deal.currency)}</dd>
            </>
          ) : null}
          {deal.originalMinor !== undefined && deal.saleMinor !== undefined && deal.originalMinor > deal.saleMinor ? (
            <>
              <dt className="font-semibold text-heading">Original price</dt>
              <dd>
                {formatMoney(deal.originalMinor, deal.currency)}
                {deal.discountPercent !== undefined ? ` (${deal.discountPercent}% off, calculated from both prices)` : ""}
              </dd>
            </>
          ) : null}
          {data.categories.length > 0 ? (
            <>
              <dt className="font-semibold text-heading">Categories</dt>
              <dd className="flex flex-wrap gap-x-4">
                {data.categories.map((c) => (
                  <Link key={c.slug} href={links.category(c.slug, c.parent?.slug)} className="inline-flex min-h-11 items-center text-brand-700 hover:underline">
                    {c.name}
                  </Link>
                ))}
              </dd>
            </>
          ) : null}
          {data.occasions.length > 0 ? (
            <>
              <dt className="font-semibold text-heading">Good for</dt>
              <dd className="flex flex-wrap gap-x-4">
                {data.occasions.map((o) => (
                  <Link key={o.slug} href={links.holiday(o.slug)} className="inline-flex min-h-11 items-center text-brand-700 hover:underline">
                    {o.name}
                  </Link>
                ))}
              </dd>
            </>
          ) : null}
        </dl>
        <p className="mt-4 text-sm text-muted">Prices and availability are set by the merchant and can change at any time. Check the final price at checkout.</p>
      </section>

      {data.relatedDeals.length > 0 ? (
        <section aria-labelledby="deal-related" className="mt-10">
          <SectionHeading id="deal-related" title="Related deals" />
          <ul className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
            {data.relatedDeals.map((d) => (
              <li key={d.id}>
                <DealCard deal={d} nav={nav} {...(links.deal ? { hrefFor: links.deal } : {})} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.relatedStores.length > 0 ? (
        <section aria-labelledby="deal-stores" className="mt-10">
          <SectionHeading id="deal-stores" title="Similar stores" />
          <StoreGrid stores={data.relatedStores} nav={nav} hrefFor={links.store} />
        </section>
      ) : null}
    </Container>
  );
}
