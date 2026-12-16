import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DIRECTORY_LETTERS, type NavOptions } from "@/config/navigation";
import { parsePageParam } from "@/features/directory/seo";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { CategoryDirectory } from "@/components/directory/category-directory";
import { CategoryPage } from "@/components/directory/category-page";
import { SearchResults } from "@/components/directory/search-results";
import { StoresDirectory } from "@/components/directory/stores-directory";
import { sampleCategoryDirectory, sampleCategoryPage, sampleSearch, sampleStoresDirectory } from "./_preview/fixtures";

/**
 * DEVELOPMENT-ONLY DIRECTORY AND SEARCH PREVIEW (Phase 5).
 * - `.dev.tsx` pages exist only under `next dev`; notFound() is a second layer.
 * - Renders the PRODUCTION directory, category and search components with
 *   FICTIONAL "Sample" stores and sample figures that never touch MongoDB,
 *   so counts, best verified offers, pagination and coupons can be reviewed.
 * - `?view=stores|letter|categories|category|subcategory|search`, `&page=N`,
 *   `&letter=a`, `&q=…`, `&state=empty`.
 * - Every store, category and coupon link stays inside this preview.
 */
export const metadata: Metadata = { title: "Directory preview (development)", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const NAV: NavOptions = {};
const BASE = "/dev/directory/";
const VIEWS = ["stores", "letter", "categories", "category", "subcategory", "search"] as const;
type View = (typeof VIEWS)[number];

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const href = (params: Record<string, string | number | undefined>) => {
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "" && v !== 1)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
  return qs ? `${BASE}?${qs}` : BASE;
};

export default function DirectoryPreview({ searchParams }: { searchParams: SearchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <Suspense fallback={null}>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const view: View = (VIEWS as readonly string[]).includes(one(sp.view)) ? (one(sp.view) as View) : "stores";
  const empty = one(sp.state) === "empty";
  const state = empty ? "empty" : undefined;
  const page = parsePageParam(sp.page, 1000) ?? 1;
  const letter = (DIRECTORY_LETTERS as readonly string[]).includes(one(sp.letter)) ? one(sp.letter) : "a";
  const q = one(sp.q).slice(0, 64);
  const now = new Date();
  const storeHref = () => "/dev/store/";
  const categoryLinks = {
    category: () => href({ view: "category", state }),
    subcategory: () => href({ view: "subcategory", state }),
  };

  let body: React.ReactNode;
  if (view === "stores" || view === "letter") {
    const l = view === "letter" ? letter : null;
    body = (
      <StoresDirectory
        data={sampleStoresDirectory(now, l, page, empty)}
        nav={NAV}
        links={{
          all: href({ view: "stores", state }),
          letter: (b) => href({ view: "letter", letter: b, state }),
          page: (p) => href({ view, letter: l ?? undefined, page: p, state }),
          category: () => href({ view, letter: l ?? undefined, state }),
          categoryPage: () => href({ view: "category", state }),
          store: storeHref,
        }}
      />
    );
  } else if (view === "categories") {
    body = <CategoryDirectory data={sampleCategoryDirectory(empty)} links={categoryLinks} />;
  } else if (view === "category" || view === "subcategory") {
    body = (
      <CategoryPage
        data={sampleCategoryPage(now, page, view === "subcategory", empty)}
        nav={NAV}
        links={{
          categories: href({ view: "categories", state }),
          ...categoryLinks,
          page: (p) => href({ view, page: p, state }),
          storesFiltered: () => href({ view: "stores", state }),
          store: storeHref,
          deal: () => "/dev/deals/?view=deal",
        }}
      />
    );
  } else {
    body = (
      <SearchResults
        data={sampleSearch(now, empty ? "" : q, page)}
        rawQuery={empty ? "" : q}
        nav={NAV}
        links={{
          action: BASE,
          actionFields: { view: "search" },
          page: (p) => href({ view: "search", q, page: p }),
          stores: href({ view: "stores" }),
          categories: href({ view: "categories" }),
          ...categoryLinks,
          store: storeHref,
          deal: () => "/dev/deals/?view=deal",
        }}
      />
    );
  }

  const tabs: [string, string][] = [
    ["All stores", href({ view: "stores" })],
    ["Letter A", href({ view: "letter", letter: "a" })],
    ["Categories", href({ view: "categories" })],
    ["Category", href({ view: "category" })],
    ["Subcategory", href({ view: "subcategory" })],
    ["Search “sample”", href({ view: "search", q: "sample" })],
    ["No results", href({ view: "search", q: "zzzz" })],
    [empty ? "With samples" : "Empty state", href({ view, letter: view === "letter" ? letter : undefined, state: empty ? undefined : "empty" })],
  ];
  return (
    <>
      <div role="note" className="bg-featured-bg px-4 py-2 text-center text-sm font-medium text-featured-fg">
        Development preview: fictional sample stores, counts and coupons (not from the database).{" "}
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
