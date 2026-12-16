import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { defaultOpenGraph } from "@/config/brand";
import type { NavOptions } from "@/config/navigation";
import { SITE } from "@/config/site";
import { MAX_PAGE } from "@/features/directory/constants";
import { productionSearchLinks } from "@/features/directory/links";
import { searchSite } from "@/features/directory/queries";
import { directoryMetadata, parsePageParam } from "@/features/directory/seo";
import type { SearchResultsData } from "@/features/directory/types";
import { SEARCH_QUERY_MAX } from "@/features/search/match";
import { getDb } from "@/lib/db/client";
import { safeErrorMessage } from "@/lib/errors";
import { checkIpRateLimit } from "@/lib/security/request-rate-limit";
import { Alert } from "@/components/ui/alert";
import { DirectoryLoading } from "@/components/directory/directory-loading";
import { SearchResults } from "@/components/directory/search-results";

const NAV: NavOptions = {};
/** Search page requests per IP per minute (same budget as the autocomplete API). */
const SEARCH_PAGE_LIMIT = 30;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Internal search results are never indexed (D-066). The query is not repeated in the title. */
export function generateMetadata(): Metadata {
  return directoryMetadata({
    title: "Search stores",
    description: "Search WorthACent by store name or website address.",
    canonicalPath: null,
    noindex: true,
    indexable: SITE.indexable,
    siteUrl: SITE.url,
    defaultOpenGraph,
  });
}

/** /search/?q= (MASTER_PROMPT §14, Phase 5). Request-time only: free-text results are not cached. */
export default function SearchRoute({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DirectoryLoading label="Searching" />}>
      <SearchContent searchParams={searchParams} />
    </Suspense>
  );
}

const EMPTY: SearchResultsData = { query: "", stores: [], total: 0, page: 1, pageCount: 1, truncated: false, categories: [], coupons: [], deals: [] };

async function SearchContent({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const rawQuery = first(sp.q).slice(0, SEARCH_QUERY_MAX * 2);
  const page = parsePageParam(sp.page, MAX_PAGE);
  if (page === null) notFound();
  const links = productionSearchLinks(rawQuery.trim().slice(0, SEARCH_QUERY_MAX));
  if (!rawQuery.trim()) return <SearchResults data={EMPTY} rawQuery="" nav={NAV} links={links} />;

  let outcome: { kind: "ok"; data: SearchResultsData | null } | { kind: "limited" } | { kind: "error" };
  try {
    const db = await getDb();
    // The rate limiter needs only the forwarding header (trusted proxy hops, D-040).
    const limit = await checkIpRateLimit(db, new Request("http://localhost/search/", { headers: await headers() }), "searchpage", SEARCH_PAGE_LIMIT, 60);
    outcome = limit.allowed ? { kind: "ok", data: await searchSite(db, rawQuery, page) } : { kind: "limited" };
  } catch (err) {
    console.error("[search]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    outcome = { kind: "error" };
  }
  if (outcome.kind !== "ok") {
    return (
      <SearchResults
        data={{ ...EMPTY, query: rawQuery }}
        rawQuery={rawQuery}
        nav={NAV}
        links={links}
        notice={
          outcome.kind === "limited" ? (
            <Alert tone="warning" title="Too many searches">
              Please wait a minute and try again.
            </Alert>
          ) : (
            <Alert tone="error" title="Search is unavailable right now">
              Please try again in a moment, or browse the store directory.
            </Alert>
          )
        }
      />
    );
  }
  const data = outcome.data;
  if (!data) notFound();
  return <SearchResults data={data} rawQuery={rawQuery} nav={NAV} links={links} />;
}
