import Link from "next/link";
import { Flame, Tag, X } from "lucide-react";
import type { NavOptions } from "@/config/navigation";
import {
  DEAL_SORTS,
  DEALS_PAGE_SIZE,
  DISCOUNT_MINIMUMS,
  isFilteredDeals,
  PRICE_BUCKETS,
  priceBucket,
  withDealFilters,
  type DealFilters,
} from "@/features/deal-pages/filters";
import type { DealsDirectoryData, FacetOption } from "@/features/deal-pages/types";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Container } from "@/components/ui/container";
import { Pagination } from "@/components/ui/pagination";
import { SectionHeading } from "@/components/ui/section-heading";
import { EmptyState } from "@/components/ui/states";
import { DealCard, type DealHref } from "@/components/home/deal-card";

export type DealsDirectoryLinks = {
  /** The URL of a directory view (one URL per view; see dealFiltersQuery). */
  view: (f: DealFilters) => string;
  /** Previews: where deal cards lead (production: the deal page). */
  deal?: DealHref;
};

/** How many store options show before "More stores". */
const STORE_CHIPS = 12;

/**
 * /deals/ (Phase 6): today's hottest deals, then the latest live deals with
 * store, category, price and discount filters, five sorts and pagination.
 * Plain links throughout, so every filter works without JavaScript. Filter
 * links are rel="nofollow" (their views are noindex, D-069).
 */
export function DealsDirectory({ data, nav, links }: { data: DealsDirectoryData; nav: NavOptions; links: DealsDirectoryLinks }) {
  const { filters: f, total } = data;
  const filtered = isFilteredDeals(f);
  const heading = data.store ? `${data.store.name} deals` : data.category ? `${data.category.name} deals` : "Today's deals";
  const first = (f.page - 1) * DEALS_PAGE_SIZE + 1;
  const cardProps = links.deal ? { hrefFor: links.deal } : {};
  const active: { label: string; clear: DealFilters }[] = [
    ...(data.store ? [{ label: `Store: ${data.store.name}`, clear: withDealFilters(f, { store: null }) }] : []),
    ...(data.category ? [{ label: `Category: ${data.category.name}`, clear: withDealFilters(f, { category: null }) }] : []),
    ...(f.price ? [{ label: `Price: ${priceBucket(f.price).label}`, clear: withDealFilters(f, { price: null }) }] : []),
    ...(f.discount ? [{ label: `${f.discount}% off or more`, clear: withDealFilters(f, { discount: null }) }] : []),
  ];
  const reset = withDealFilters(f, { store: null, category: null, price: null, discount: null, sort: "latest" });

  return (
    <Container className="py-6 lg:py-8">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, ...(filtered ? [{ label: "Deals", href: links.view(reset) }, { label: heading }] : [{ label: "Deals" }])]} />
      <header className="mt-4">
        <h1 className="text-h1">{heading}</h1>
        <p className="mt-2 max-w-3xl text-muted-strong">
          {total === 0
            ? "No live deals match this view right now."
            : `${total} live ${total === 1 ? "deal" : "deals"}. Prices are shown as the merchant listed them; a discount appears only when it is calculated from the original and sale prices.`}
        </p>
      </header>

      {data.hottest.length > 0 ? (
        <section aria-labelledby="deals-hottest" className="mt-8">
          <SectionHeading
            id="deals-hottest"
            title={
              <span className="inline-flex items-center gap-2">
                <Flame aria-hidden="true" className="size-5 text-danger" /> Today&apos;s hottest deals
              </span>
            }
            description="Deals our team featured. Featured placement is an editorial choice, not a merchant partnership."
          />
          <ul className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
            {data.hottest.slice(0, 8).map((d) => (
              <li key={d.id}>
                <DealCard deal={d} nav={nav} {...cardProps} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-8 space-y-4" id="filters">
        <h2 className="text-h3">Filter deals</h2>
        {data.categoryOptions.length > 0 ? (
          <FilterGroup label="Category">
            <Chip href={links.view(withDealFilters(f, { category: null }))} active={f.category === null}>
              All
            </Chip>
            {data.categoryOptions.map((c) => (
              <Chip key={c.slug} href={links.view(withDealFilters(f, { category: c.slug }))} active={f.category === c.slug} count={c.count}>
                {c.name}
              </Chip>
            ))}
          </FilterGroup>
        ) : null}
        {data.storeOptions.length > 0 ? <StoreFilter options={data.storeOptions} f={f} links={links} /> : null}
        <FilterGroup label="Price">
          <Chip href={links.view(withDealFilters(f, { price: null }))} active={f.price === null}>
            Any price
          </Chip>
          {PRICE_BUCKETS.map((b) => (
            <Chip key={b.id} href={links.view(withDealFilters(f, { price: b.id }))} active={f.price === b.id}>
              {b.label}
            </Chip>
          ))}
        </FilterGroup>
        <FilterGroup label="Discount">
          <Chip href={links.view(withDealFilters(f, { discount: null }))} active={f.discount === null}>
            Any discount
          </Chip>
          {DISCOUNT_MINIMUMS.map((n) => (
            <Chip key={n} href={links.view(withDealFilters(f, { discount: n }))} active={f.discount === n}>
              {n}% off or more
            </Chip>
          ))}
        </FilterGroup>
      </div>

      <section aria-labelledby="deals-latest" className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="deals-latest" className="text-h2">
            {f.sort === "latest" ? "Latest shopping deals" : `Deals: ${DEAL_SORTS.find((s) => s.id === f.sort)!.label.toLowerCase()}`}
          </h2>
          <nav aria-label="Sort deals">
            <ul className="flex flex-wrap gap-2">
              {DEAL_SORTS.map((s) => (
                <li key={s.id}>
                  <Link
                    href={links.view(withDealFilters(f, { sort: s.id }))}
                    rel="nofollow"
                    aria-current={f.sort === s.id ? "true" : undefined}
                    className={cn(
                      "inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium",
                      f.sort === s.id ? "bg-bg-alt font-semibold text-heading" : "text-brand-700 hover:underline",
                    )}
                  >
                    {s.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        {active.length > 0 ? (
          <ul aria-label="Applied filters" className="mt-3 flex flex-wrap gap-2">
            {active.map((a) => (
              <li key={a.label}>
                <Link
                  href={links.view(a.clear)}
                  rel="nofollow"
                  className="inline-flex min-h-11 items-center gap-1 rounded-full bg-brand-50 px-3 text-sm font-medium text-brand-900 hover:underline"
                  aria-label={`Remove filter ${a.label}`}
                >
                  {a.label} <X aria-hidden="true" className="size-4" />
                </Link>
              </li>
            ))}
            <li>
              <Link href={links.view(reset)} rel="nofollow" className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-brand-700 hover:underline">
                Clear all
              </Link>
            </li>
          </ul>
        ) : null}

        {data.deals.length > 0 ? (
          <>
            {data.pageCount > 1 ? (
              <p className="mt-3 text-sm text-muted">
                Showing {first}–{first + data.deals.length - 1} of {total}
              </p>
            ) : null}
            <ul className="mt-4 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
              {data.deals.map((d) => (
                <li key={d.id}>
                  <DealCard deal={d} nav={nav} {...cardProps} />
                </li>
              ))}
            </ul>
            <div className="mt-6 flex justify-center">
              <Pagination current={f.page} total={data.pageCount} hrefFor={(page) => links.view({ ...f, page })} />
            </div>
          </>
        ) : (
          <div className="mt-4">
            <EmptyState
              icon={<Tag aria-hidden="true" className="size-6" />}
              title={filtered ? "No deals match these filters" : "No live deals yet"}
              description={
                filtered
                  ? "Try removing a filter. Deals appear here only while they are live."
                  : "Deals appear here once our team publishes them with the merchant's listed prices."
              }
              action={
                filtered ? (
                  <Link href={links.view(reset)} rel="nofollow" className={buttonClasses("secondary")}>
                    Show all deals
                  </Link>
                ) : undefined
              }
            />
          </div>
        )}
      </section>
    </Container>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <nav aria-label={`Filter deals by ${label.toLowerCase()}`}>
      <h3 className="mb-2 text-sm font-semibold text-heading">{label}</h3>
      <ul className="flex flex-wrap gap-2">{children}</ul>
    </nav>
  );
}

function Chip({ href, active, count, children }: { href: string; active: boolean; count?: number; children: React.ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        rel="nofollow"
        aria-current={active ? "true" : undefined}
        className={cn(
          "inline-flex min-h-11 items-center gap-1 rounded-full border px-4 text-sm font-medium",
          active ? "border-brand-700 bg-brand-700 text-white" : "border-border bg-white text-heading hover:border-brand-700 hover:text-brand-700",
        )}
      >
        {children}
        {count !== undefined ? <span className="text-xs">({count})</span> : null}
      </Link>
    </li>
  );
}

function StoreFilter({ options, f, links }: { options: FacetOption[]; f: DealFilters; links: DealsDirectoryLinks }) {
  const shown = options.slice(0, STORE_CHIPS);
  // Keep the applied store visible even when it is not among the first chips.
  const applied = f.store && !shown.some((o) => o.slug === f.store) ? options.find((o) => o.slug === f.store) : undefined;
  const more = options.slice(STORE_CHIPS).filter((o) => o.slug !== applied?.slug);
  return (
    <FilterGroup label="Store">
      <Chip href={links.view(withDealFilters(f, { store: null }))} active={f.store === null}>
        All stores
      </Chip>
      {[...shown, ...(applied ? [applied] : [])].map((s) => (
        <Chip key={s.slug} href={links.view(withDealFilters(f, { store: s.slug }))} active={f.store === s.slug} count={s.count}>
          {s.name}
        </Chip>
      ))}
      {more.length > 0 ? (
        <li className="w-full">
          <details>
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-brand-700">More stores ({more.length})</summary>
            <ul className="mt-2 flex flex-wrap gap-2">
              {more.map((s) => (
                <Chip key={s.slug} href={links.view(withDealFilters(f, { store: s.slug }))} active={false} count={s.count}>
                  {s.name}
                </Chip>
              ))}
            </ul>
          </details>
        </li>
      ) : null}
    </FilterGroup>
  );
}
