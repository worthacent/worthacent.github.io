import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { AFFILIATE_NETWORK_HOSTS } from "@/config/affiliate-networks";
import { storeOptionsForForm } from "@/features/admin/catalog/form-options";
import { oneParam, parsePage } from "@/features/admin/catalog/shared";
import { CLICK_WINDOW_DAYS } from "@/features/admin/dashboard";
import { listAffiliateLinks } from "@/features/admin/affiliates/repository";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading, cell, DataTable, FilterBar, ListPagination, ResultCount, tableLink } from "@/components/admin/catalog-ui";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Affiliate links", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Affiliate links (Phase 8C, D-079). Administrators and super administrators only. */
export default function AdminAffiliateLinksPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Links searchParams={searchParams} />
    </Suspense>
  );
}

const ACTIVE_FILTER = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];
const SCOPE_FILTER = [
  { value: "store", label: "Whole store" },
  { value: "coupon", label: "One coupon" },
  { value: "deal", label: "One deal" },
];

async function Links({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("affiliate.manage");
  const sp = await searchParams;
  const params = { store: oneParam(sp.store, 100), active: oneParam(sp.active, 20), scope: oneParam(sp.scope, 20) };
  const db = await getDb();
  const [list, stores] = await Promise.all([listAffiliateLinks(db, { ...params, page: parsePage(sp.page) }), storeOptionsForForm(db)]);
  return (
    <>
      <AdminHeading
        title="Affiliate links"
        description={`Outbound links that replace the merchant's own address for a store, a coupon or a deal. Click counts are real outbound clicks from the last 30 and ${CLICK_WINDOW_DAYS} days (the retention limit). Revenue and conversions are not shown: WorthACent has no affiliate network data.`}
        action={
          <ButtonLink href="/admin/affiliate-links/new/" variant="primary">
            Add a link
          </ButtonLink>
        }
      />
      {AFFILIATE_NETWORK_HOSTS.length === 0 ? (
        <Alert tone="info" className="mb-6">
          No affiliate networks are approved yet (owner decision O-9), so links can only point to the merchant&apos;s own website. Without an active link, clicks go to the merchant&apos;s website.
        </Alert>
      ) : null}
      <FilterBar
        label="Filter affiliate links"
        clearHref="/admin/affiliate-links/"
        selects={[
          { name: "store", label: "Store", value: params.store, options: stores },
          { name: "active", label: "Status", value: params.active, options: ACTIVE_FILTER },
          { name: "scope", label: "Scope", value: params.scope, options: SCOPE_FILTER },
        ]}
      />
      <ResultCount total={list.total} noun={["link", "links"]} />
      {list.rows.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No affiliate links" description="Outbound clicks use the merchants' own websites. Add a link only for a program WorthACent has joined." />
      ) : (
        <DataTable caption="Affiliate links, most recently changed first" head={["Link", "Store", "Scope", "Status", `Clicks (30 / ${CLICK_WINDOW_DAYS} days)`]}>
          {list.rows.map((l) => (
            <tr key={l.id}>
              <td className={cell}>
                <Link href={`/admin/affiliate-links/${l.id}/`} className={tableLink}>
                  {l.network}
                </Link>
                <span className="mt-1 block break-all text-muted-strong">{l.host}</span>
              </td>
              <td className={`${cell} text-muted-strong`}>{l.storeName}</td>
              <td className={`${cell} text-muted-strong`}>{l.scopeLabel}</td>
              <td className={cell}>{l.active ? <Badge tone={l.inUse ? "verified" : "info"}>{l.inUse ? "Active, in use" : "Active"}</Badge> : <Badge>Inactive</Badge>}</td>
              <td className={`${cell} tabular-nums`}>
                {l.clicks30} / {l.clicksRetained}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <ListPagination page={list.page} pages={list.pages} base="/admin/affiliate-links/" params={params} />
    </>
  );
}
