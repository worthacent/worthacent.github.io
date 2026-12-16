import Link from "next/link";
import { Store } from "lucide-react";
import type { NavOptions } from "@/config/navigation";
import { CATEGORY_PAGE_SIZE } from "@/features/directory/constants";
import type { CategoryPageData } from "@/features/directory/types";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Container } from "@/components/ui/container";
import { Pagination } from "@/components/ui/pagination";
import { SectionHeading } from "@/components/ui/section-heading";
import { EmptyState } from "@/components/ui/states";
import { CouponCard } from "@/components/home/coupon-card";
import { DealCard } from "@/components/home/deal-card";
import { StoreGrid } from "./directory-store-card";

export type CategoryPageLinks = {
  categories: string;
  category: (slug: string) => string;
  subcategory: (parentSlug: string, slug: string) => string;
  page: (page: number) => string;
  /** The All Stores directory filtered to this (top-level) category. */
  storesFiltered?: (slug: string) => string;
  store?: (slug: string) => string;
  /** Previews: where deal cards lead (production: the deal page). */
  deal?: (slug: string) => string;
};

/**
 * /category/{slug}/ and /category/{slug}/{sub}/ (§16): description,
 * subcategories, the category's published stores with live counts, and the
 * currently verified coupons and active deals of those stores when any exist.
 * Empty sections are left out, never padded.
 */
export function CategoryPage({ data, nav, links }: { data: CategoryPageData; nav: NavOptions; links: CategoryPageLinks }) {
  const { category, parent, total } = data;
  const top = parent ?? category;
  const crumbs = [
    { label: "Home", href: "/" },
    { label: "Categories", href: links.categories },
    ...(parent ? [{ label: parent.name, href: links.category(parent.slug) }] : []),
    { label: category.name },
  ];
  const first = (data.page - 1) * CATEGORY_PAGE_SIZE + 1;
  return (
    <Container className="py-6 lg:py-8">
      <Breadcrumbs items={crumbs} />
      <header className="mt-4">
        <h1 className="text-h1">{category.name} coupons &amp; promo codes</h1>
        {category.description ? <p className="mt-2 max-w-3xl text-muted-strong">{category.description}</p> : null}
        <p className="mt-2 text-sm text-muted">
          {total === 0 ? "No published stores in this category yet." : `${total} ${total === 1 ? "store" : "stores"} in ${category.name}.`}
        </p>
      </header>

      {data.subcategories.length > 0 ? (
        <nav aria-label={parent ? `Other ${parent.name} subcategories` : `${category.name} subcategories`} className="mt-5">
          <h2 className="mb-2 text-sm font-semibold text-heading">{parent ? `More in ${parent.name}` : "Subcategories"}</h2>
          <ul className="flex flex-wrap gap-2">
            {parent ? (
              <li>
                <Link href={links.category(parent.slug)} className={chip(false)}>
                  All {parent.name}
                </Link>
              </li>
            ) : null}
            {data.subcategories.map((s) => (
              <li key={s.slug}>
                <Link
                  href={links.subcategory(top.slug, s.slug)}
                  aria-current={parent && s.slug === category.slug ? "page" : undefined}
                  className={chip(Boolean(parent) && s.slug === category.slug)}
                >
                  {s.name} <span className="text-xs">({s.storeCount})</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {data.coupons.length > 0 ? (
        <section aria-labelledby="category-coupons" className="mt-8">
          <SectionHeading id="category-coupons" title={`Verified ${category.name} coupons`} description="Codes whose most recent check succeeded within the verification window." />
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.coupons.map((c) => (
              <li key={c.offerId}>
                <CouponCard coupon={c} nav={nav} {...(links.store ? { storeHrefFor: links.store } : {})} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="category-stores" className="mt-8">
        <SectionHeading id="category-stores" title={`${category.name} stores`} />
        {data.stores.length > 0 ? (
          <>
            {data.pageCount > 1 ? (
              <p className="mb-3 text-sm text-muted">
                Showing {first}–{first + data.stores.length - 1} of {total}
              </p>
            ) : null}
            <StoreGrid stores={data.stores} nav={nav} {...(links.store ? { hrefFor: links.store } : {})} />
            <div className="mt-6 flex justify-center">
              <Pagination current={data.page} total={data.pageCount} hrefFor={links.page} />
            </div>
          </>
        ) : (
          <EmptyState
            icon={<Store aria-hidden="true" className="size-6" />}
            title="No stores here yet"
            description="Stores appear in this category once they are published."
            action={
              parent ? (
                <Link href={links.category(parent.slug)} className={buttonClasses("secondary")}>
                  See all {parent.name} stores
                </Link>
              ) : (
                <Link href={links.categories} className={buttonClasses("secondary")}>
                  Browse all categories
                </Link>
              )
            }
          />
        )}
      </section>

      {data.deals.length > 0 ? (
        <section aria-labelledby="category-deals" className="mt-8">
          <SectionHeading id="category-deals" title={`${category.name} deals`} />
          <ul className="grid gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
            {data.deals.map((d) => (
              <li key={d.id}>
                <DealCard deal={d} nav={nav} {...(links.deal ? { hrefFor: (x: { slug: string }) => links.deal!(x.slug) } : {})} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <nav aria-label="More ways to browse" className="mt-10 flex flex-wrap gap-x-6 border-t border-border pt-4 text-sm">
        <Link href={links.categories} className="inline-flex min-h-11 items-center font-medium text-brand-700 underline-offset-2 hover:underline">
          All categories
        </Link>
        {links.storesFiltered && !parent ? (
          <Link href={links.storesFiltered(category.slug)} className="inline-flex min-h-11 items-center font-medium text-brand-700 underline-offset-2 hover:underline">
            {category.name} stores A–Z
          </Link>
        ) : null}
      </nav>
    </Container>
  );
}

function chip(active: boolean) {
  return cn(
    "inline-flex min-h-11 items-center gap-1 rounded-full border px-4 text-sm font-medium",
    active ? "border-brand-700 bg-brand-700 text-white" : "border-border bg-white text-heading hover:border-brand-700 hover:text-brand-700",
  );
}
