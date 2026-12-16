import Link from "next/link";
import { Store } from "lucide-react";
import type { NavOptions } from "@/config/navigation";
import type { StoresDirectoryData } from "@/features/directory/types";
import { DIRECTORY_PAGE_SIZE } from "@/features/directory/constants";
import { letterHeading } from "@/features/directory/seo";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Container } from "@/components/ui/container";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { StoreGrid } from "./directory-store-card";
import { LetterNav } from "./letter-nav";

export type StoresDirectoryLinks = {
  all: string;
  letter: (bucket: string) => string;
  /** Page N of the current view (letter and category kept). */
  page: (page: number) => string;
  /** The current letter view with this category filter, or none. */
  category: (slug: string | null) => string;
  /** The category's own page, when category pages exist. */
  categoryPage?: (slug: string) => string;
  store?: (slug: string) => string;
};

/** /stores/ and /stores/{letter}/ (§15). Every figure comes from published records. */
export function StoresDirectory({ data, nav, links }: { data: StoresDirectoryData; nav: NavOptions; links: StoresDirectoryLinks }) {
  const { letter, category, total } = data;
  const heading = letter ? letterHeading(letter) : "All stores A–Z";
  const crumbs = [
    { label: "Home", href: "/" },
    ...(letter ? [{ label: "Stores", href: links.all }, { label: letter === "0-9" ? "#" : letter.toUpperCase() }] : [{ label: "Stores" }]),
  ];
  const query = category ? `?category=${category.slug}` : "";
  const first = (data.page - 1) * DIRECTORY_PAGE_SIZE + 1;
  return (
    <Container className="py-6 lg:py-8">
      <Breadcrumbs items={crumbs} />
      <header className="mt-4">
        <h1 className="text-h1">
          {heading}
          {category ? <span className="block text-lg font-semibold text-muted-strong sm:text-xl">in {category.name}</span> : null}
        </h1>
        <p className="mt-2 max-w-3xl text-muted-strong">
          {total === 0
            ? "No published stores match this view yet."
            : `${total} ${total === 1 ? "store" : "stores"}${category ? ` in ${category.name}` : ""}. Open a store to see its current coupon codes and deals, each with its verification history.`}
        </p>
      </header>

      <div className="mt-5 space-y-4">
        <LetterNav letters={data.letters} current={letter} hrefFor={links.letter} allHref={links.all} query={query} />
        {data.categories.length > 0 ? (
          <nav aria-label="Filter stores by category">
            <h2 className="mb-2 text-sm font-semibold text-heading">Filter by category</h2>
            <ul className="flex flex-wrap gap-2">
              <li>
                <Link
                  href={links.category(null)}
                  rel="nofollow"
                  aria-current={category === null ? "true" : undefined}
                  className={chip(category === null)}
                >
                  All categories
                </Link>
              </li>
              {data.categories.map((c) => (
                <li key={c.slug}>
                  <Link href={links.category(c.slug)} rel="nofollow" aria-current={category?.slug === c.slug ? "true" : undefined} className={chip(category?.slug === c.slug)}>
                    {c.name} <span className="text-xs">({c.storeCount})</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>

      <section aria-labelledby="stores-results" className="mt-6">
        <h2 id="stores-results" className="sr-only">
          Stores
        </h2>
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
            title={category ? `No ${category.name} stores ${letter ? `under ${letter === "0-9" ? "#" : letter.toUpperCase()}` : "yet"}` : "No stores here yet"}
            description="We list a store only once it is published. Try another letter or category."
            action={
              <Link href={links.all} className={buttonClasses("secondary")}>
                See all stores
              </Link>
            }
          />
        )}
        {category && links.categoryPage ? (
          <p className="mt-6 text-sm">
            <Link href={links.categoryPage(category.slug)} className="inline-flex min-h-11 items-center font-medium text-brand-700 underline-offset-2 hover:underline">
              Go to the {category.name} category page
            </Link>
          </p>
        ) : null}
      </section>
    </Container>
  );
}

function chip(active: boolean) {
  return cn(
    "inline-flex min-h-11 items-center gap-1 rounded-full border px-4 text-sm font-medium",
    active ? "border-brand-700 bg-brand-700 text-white" : "border-border bg-white text-heading hover:border-brand-700 hover:text-brand-700",
  );
}
