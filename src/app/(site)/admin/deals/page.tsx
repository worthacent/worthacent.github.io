import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { formatMoney } from "@/lib/format";
import { storeOptionsForForm } from "@/features/admin/catalog/form-options";
import { listAdminDeals } from "@/features/admin/catalog/offers";
import { OFFER_STATE_FILTER, OFFER_STATUS_FILTER, oneParam, parsePage } from "@/features/admin/catalog/shared";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, cell, DataTable, FilterBar, ListPagination, ResultCount, StatusBadge, tableLink } from "@/components/admin/catalog-ui";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Deals", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function AdminDealsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Deals searchParams={searchParams} />
    </Suspense>
  );
}

async function Deals({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("catalog.manage");
  const sp = await searchParams;
  const params = { q: oneParam(sp.q, 64), status: oneParam(sp.status, 20), state: oneParam(sp.state, 20), store: oneParam(sp.store, 100) };
  const db = await getDb();
  const [list, stores] = await Promise.all([listAdminDeals(db, { ...params, page: parsePage(sp.page) }), storeOptionsForForm(db)]);
  return (
    <>
      <AdminHeading
        title="Deals"
        description="Product deals, most recently changed first. The percentage off is always calculated from the two prices."
        action={
          <ButtonLink href={`/admin/deals/new/${params.store ? `?store=${encodeURIComponent(params.store)}` : ""}`} variant="primary">
            Add a deal
          </ButtonLink>
        }
      />
      <FilterBar
        label="Filter deals"
        clearHref="/admin/deals/"
        search={{ name: "q", label: "Title", value: params.q }}
        selects={[
          { name: "store", label: "Store", value: params.store, options: stores },
          { name: "status", label: "Status", value: params.status, options: OFFER_STATUS_FILTER },
          { name: "state", label: "Dates", value: params.state, options: OFFER_STATE_FILTER },
        ]}
      />
      <ResultCount total={list.total} noun={["deal", "deals"]} />
      {list.rows.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No deals match" description="Change the filters, or add a deal." />
      ) : (
        <DataTable caption="Deals, most recently changed first" head={["Deal", "Store", "Status", "Price", "Expires"]}>
          {list.rows.map((d) => (
            <tr key={d.publicId}>
              <td className={cell}>
                <Link href={`/admin/deals/${d.publicId}/`} className={tableLink}>
                  {d.title}
                </Link>
                <span className="mt-1 flex flex-wrap gap-1">
                  {d.featured ? <Badge tone="featured">Featured</Badge> : null}
                  {d.hasImage ? null : <Badge>No image</Badge>}
                  {d.labels.map((l) => (
                    <Badge key={l} tone="info">
                      {l}
                    </Badge>
                  ))}
                </span>
              </td>
              <td className={`${cell} text-muted-strong`}>{d.storeName}</td>
              <td className={cell}>
                <StatusBadge status={d.status} />
              </td>
              <td className={`${cell} text-muted-strong tabular-nums`}>
                {d.price?.saleMinor !== undefined ? formatMoney(d.price.saleMinor, d.price.currency) : "—"}
                {d.discountPercent !== undefined ? ` (${d.discountPercent}% off)` : ""}
              </td>
              <td className={`${cell} text-muted-strong`}>{d.expiresAt ? adminDate(d.expiresAt) : "No end date"}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <ListPagination page={list.page} pages={list.pages} base="/admin/deals/" params={params} />
    </>
  );
}
