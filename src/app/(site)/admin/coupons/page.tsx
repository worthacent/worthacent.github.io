import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { storeOptionsForForm } from "@/features/admin/catalog/form-options";
import { listAdminCoupons } from "@/features/admin/catalog/offers";
import { OFFER_STATE_FILTER, OFFER_STATUS_FILTER, oneParam, parsePage } from "@/features/admin/catalog/shared";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, cell, DataTable, FilterBar, ListPagination, ResultCount, StatusBadge, tableLink } from "@/components/admin/catalog-ui";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Coupons", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function AdminCouponsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Coupons searchParams={searchParams} />
    </Suspense>
  );
}

const VERIFICATION = { verified: "Verified", unverified: "Not verified yet", failed: "Failed check" } as const;

async function Coupons({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("catalog.manage");
  const sp = await searchParams;
  const params = { q: oneParam(sp.q, 64), status: oneParam(sp.status, 20), state: oneParam(sp.state, 20), store: oneParam(sp.store, 100) };
  const db = await getDb();
  const [list, stores] = await Promise.all([listAdminCoupons(db, { ...params, page: parsePage(sp.page) }), storeOptionsForForm(db)]);
  return (
    <>
      <AdminHeading
        title="Coupons"
        description="Most recently changed first. Verification comes only from verification records and is not edited here."
        action={
          <ButtonLink href={`/admin/coupons/new/${params.store ? `?store=${encodeURIComponent(params.store)}` : ""}`} variant="primary">
            Add a coupon
          </ButtonLink>
        }
      />
      <FilterBar
        label="Filter coupons"
        clearHref="/admin/coupons/"
        search={{ name: "q", label: "Title", value: params.q }}
        selects={[
          { name: "store", label: "Store", value: params.store, options: stores },
          { name: "status", label: "Status", value: params.status, options: OFFER_STATUS_FILTER },
          { name: "state", label: "Dates", value: params.state, options: OFFER_STATE_FILTER },
        ]}
      />
      <ResultCount total={list.total} noun={["coupon", "coupons"]} />
      {list.rows.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No coupons match" description="Change the filters, or add a coupon." />
      ) : (
        <DataTable caption="Coupons, most recently changed first" head={["Coupon", "Store", "Status", "Verification", "Expires"]}>
          {list.rows.map((c) => (
            <tr key={c.offerId}>
              <td className={cell}>
                <Link href={`/admin/coupons/${c.offerId}/`} className={tableLink}>
                  {c.title}
                </Link>
                <span className="mt-1 flex flex-wrap gap-1">
                  <Badge>{c.hasCode ? "Code" : "No code"}</Badge>
                  {c.featured ? <Badge tone="featured">Featured</Badge> : null}
                  {c.staffPick ? <Badge tone="brand">Staff pick</Badge> : null}
                </span>
              </td>
              <td className={`${cell} text-muted-strong`}>{c.storeName}</td>
              <td className={cell}>
                <StatusBadge status={c.status} />
              </td>
              <td className={`${cell} text-muted-strong`}>{VERIFICATION[c.verification.status]}</td>
              <td className={`${cell} text-muted-strong`}>{c.expiresAt ? adminDate(c.expiresAt) : "No end date"}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <ListPagination page={list.page} pages={list.pages} base="/admin/coupons/" params={params} />
    </>
  );
}
