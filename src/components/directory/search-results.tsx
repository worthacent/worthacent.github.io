import Link from "next/link";
import { Search, SearchX } from "lucide-react";
import type { NavOptions } from "@/config/navigation";
import { SEARCH_PAGE_SIZE } from "@/features/directory/constants";
import type { SearchResultsData } from "@/features/directory/types";
import { SEARCH_QUERY_MAX } from "@/features/search/match";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";
import { Pagination } from "@/components/ui/pagination";
import { SectionHeading } from "@/components/ui/section-heading";
import { EmptyState } from "@/components/ui/states";
import { CouponCard } from "@/components/home/coupon-card";
import { DealCard } from "@/components/home/deal-card";
import { StoreGrid } from "./directory-store-card";

export type SearchLinks = {
  action: string;
  /** Extra fields the form submits (development preview only). */
  actionFields?: Record<string, string>;
  page: (page: number) => string;
  stores: string;
  categories: string;
  category: (slug: string) => string;
  subcategory: (parentSlug: string, slug: string) => string;
  store?: (slug: string) => string;
  /** Previews: where deal cards lead (production: the deal page). */
  deal?: (slug: string) => string;
};

/** Plain GET form: works without JavaScript and keeps the query in the URL. */
export function SearchForm({ action, defaultValue, hidden = {} }: { action: string; defaultValue: string; hidden?: Record<string, string> }) {
  return (
    <form role="search" action={action} method="get" className="flex max-w-2xl gap-2">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label htmlFor="search-page-q" className="sr-only">
        Search stores and categories
      </label>
      <div className="relative min-w-0 flex-1">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
        <input
          id="search-page-q"
          name="q"
          type="search"
          defaultValue={defaultValue}
          maxLength={SEARCH_QUERY_MAX}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder="Store name or website"
          className="h-12 w-full rounded-control border border-border-control bg-white pr-3 pl-10 text-base text-body placeholder:text-muted-strong focus:border-brand-700 focus:outline-2 focus:outline-offset-0 focus:outline-brand-500"
        />
      </div>
      <button type="submit" className="inline-flex h-12 shrink-0 items-center rounded-control bg-brand-700 px-5 font-semibold text-white hover:bg-brand-900">
        Search
      </button>
    </form>
  );
}

/**
 * /search/?q= (§14). Stores are ranked exact, prefix, word prefix, then
 * midword (D-065). Nothing is padded: when nothing matches, the page says so
 * and points to the directories.
 */
export function SearchResults({
  data,
  rawQuery,
  nav,
  links,
  notice,
}: {
  data: SearchResultsData;
  /** What the visitor typed (shown back to them, trimmed and capped). */
  rawQuery: string;
  nav: NavOptions;
  links: SearchLinks;
  /** A message shown instead of results (rate limit or outage). */
  notice?: React.ReactNode;
}) {
  const shown = rawQuery.trim().slice(0, SEARCH_QUERY_MAX);
  const hasQuery = data.query.length > 0;
  const nothing = hasQuery && data.total === 0 && data.categories.length === 0;
  const first = (data.page - 1) * SEARCH_PAGE_SIZE + 1;
  return (
    <Container className="py-6 lg:py-8">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Search" }]} />
      <header className="mt-4 space-y-4">
        <h1 className="text-h1 [overflow-wrap:anywhere]">{hasQuery ? <>Results for &ldquo;{shown}&rdquo;</> : "Search stores"}</h1>
        <SearchForm action={links.action} defaultValue={shown} {...(links.actionFields ? { hidden: links.actionFields } : {})} />
        {hasQuery && !notice && !nothing ? (
          <p className="text-sm text-muted-strong" role="status">
            {data.total} {data.total === 1 ? "store" : "stores"}
            {data.categories.length > 0 ? ` and ${data.categories.length} ${data.categories.length === 1 ? "category" : "categories"}` : ""} found.
          </p>
        ) : null}
      </header>

      {notice ? (
        <div className="mt-6">{notice}</div>
      ) : !hasQuery ? (
        <EmptyState
          className="mt-4"
          icon={<Search aria-hidden="true" className="size-6" />}
          title="What are you shopping for?"
          description="Search by store name or website, for example a brand name or its .com address. You can also browse every store A–Z or by category."
          action={<BrowseLinks links={links} />}
        />
      ) : nothing ? (
        <EmptyState
          className="mt-4"
          icon={<SearchX aria-hidden="true" className="size-6" />}
          title={<span className="[overflow-wrap:anywhere]">We couldn&apos;t find a match for &ldquo;{shown}&rdquo;</span>}
          description="Check the spelling, try the store's website address, or browse the directories. We only list stores that are published on WorthACent."
          action={<BrowseLinks links={links} />}
        />
      ) : (
        <>
          {data.categories.length > 0 ? (
            <section aria-labelledby="search-categories" className="mt-8">
              <SectionHeading id="search-categories" title="Categories" />
              <ul className="flex flex-wrap gap-2">
                {data.categories.map((c) => (
                  <li key={`${c.parent?.slug ?? ""}/${c.slug}`}>
                    <Link
                      href={c.parent ? links.subcategory(c.parent.slug, c.slug) : links.category(c.slug)}
                      className="inline-flex min-h-11 items-center rounded-full border border-border bg-white px-4 text-sm font-medium text-heading hover:border-brand-700 hover:text-brand-700"
                    >
                      {c.parent ? <span className="mr-1 text-muted">{c.parent.name} ›</span> : null}
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="search-stores" className="mt-8">
            <SectionHeading id="search-stores" title="Stores" />
            {data.stores.length > 0 ? (
              <>
                {data.pageCount > 1 ? (
                  <p className="mb-3 text-sm text-muted">
                    Showing {first}–{first + data.stores.length - 1} of {data.total}
                  </p>
                ) : null}
                <StoreGrid stores={data.stores} nav={nav} {...(links.store ? { hrefFor: links.store } : {})} />
                <div className="mt-6 flex justify-center">
                  <Pagination current={data.page} total={data.pageCount} hrefFor={links.page} />
                </div>
                {data.truncated ? <p className="mt-3 text-sm text-muted">Showing the best {data.total} matches. Add more letters to narrow the search.</p> : null}
              </>
            ) : (
              <p className="text-muted-strong">No store names or websites match &ldquo;{shown}&rdquo;.</p>
            )}
          </section>

          {data.coupons.length > 0 ? (
            <section aria-labelledby="search-coupons" className="mt-8">
              <SectionHeading id="search-coupons" title="Verified coupons from these stores" description="Codes whose most recent check succeeded within the verification window." />
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.coupons.map((c) => (
                  <li key={c.offerId}>
                    <CouponCard coupon={c} nav={nav} {...(links.store ? { storeHrefFor: links.store } : {})} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {data.deals.length > 0 ? (
            <section aria-labelledby="search-deals" className="mt-8">
              <SectionHeading id="search-deals" title="Matching deals" description="Live deals whose title or product name contains your search." />
              <ul className="grid gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
                {data.deals.map((d) => (
                  <li key={d.id}>
                    <DealCard deal={d} nav={nav} {...(links.deal ? { hrefFor: (x: { slug: string }) => links.deal!(x.slug) } : {})} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </Container>
  );
}

function BrowseLinks({ links }: { links: SearchLinks }) {
  const cls = "inline-flex min-h-11 items-center rounded-control border border-border-control px-4 text-sm font-semibold text-heading hover:border-brand-700 hover:text-brand-700";
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Link href={links.stores} className={cls}>
        All stores A–Z
      </Link>
      <Link href={links.categories} className={cls}>
        All categories
      </Link>
    </div>
  );
}
