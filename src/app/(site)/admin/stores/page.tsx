import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { loadCategoryOptions } from "@/features/admin/catalog/categories";
import { oneParam, parsePage, STATUS_LABELS } from "@/features/admin/catalog/shared";
import { listAdminStores } from "@/features/admin/catalog/stores";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading, cell, DataTable, FilterBar, ListPagination, ResultCount, StatusBadge, tableLink } from "@/components/admin/catalog-ui";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Merchants", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function AdminStoresPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Stores searchParams={searchParams} />
    </Suspense>
  );
}

const STATUS_FILTER = (["published", "draft", "disabled"] as const).map((s) => ({ value: s, label: STATUS_LABELS[s] }));

async function Stores({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("catalog.manage");
  const sp = await searchParams;
  const params = { q: oneParam(sp.q, 64), status: oneParam(sp.status, 20), category: oneParam(sp.category, 24) };
  const db = await getDb();
  const [list, categories] = await Promise.all([listAdminStores(db, { ...params, page: parsePage(sp.page) }), loadCategoryOptions(db)]);
  const catName = new Map(categories.map((c) => [c.id, c.parentName ? `${c.parentName} › ${c.name}` : c.name]));
  return (
    <>
      <AdminHeading
        title="Merchants"
        description="Every store in every status. Counters are calculated from offers and are not edited here."
        action={
          <ButtonLink href="/admin/stores/new/" variant="primary">
            Add a store
          </ButtonLink>
        }
      />
      <FilterBar
        label="Filter merchants"
        clearHref="/admin/stores/"
        search={{ name: "q", label: "Name, other name or domain", value: params.q }}
        selects={[
          { name: "status", label: "Status", value: params.status, options: STATUS_FILTER },
          { name: "category", label: "Category", value: params.category, options: categories.map((c) => ({ value: c.id, label: catName.get(c.id)! })) },
        ]}
      />
      <ResultCount total={list.total} noun={["store", "stores"]} />
      {list.rows.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No stores match" description="Change the filters, or add a store." />
      ) : (
        <DataTable caption="Merchants, A to Z" head={["Store", "Status", "Categories", "Active coupons", "Active deals"]}>
          {list.rows.map((s) => (
            <tr key={s.publicId}>
              <td className={cell}>
                <Link href={`/admin/stores/${s.publicId}/`} className={tableLink}>
                  {s.name}
                </Link>
                <span className="block text-xs text-muted-strong">{s.domain ?? s.slug}{s.featuredOnHome ? " · featured" : ""}</span>
              </td>
              <td className={cell}>
                <StatusBadge status={s.status} />
              </td>
              <td className={`${cell} text-muted-strong`}>{s.categoryIds.map((id) => catName.get(id.toHexString())).filter(Boolean).join(", ") || "—"}</td>
              <td className={`${cell} tabular-nums`}>{s.stats.activeCoupons}</td>
              <td className={`${cell} tabular-nums`}>{s.stats.activeDeals}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <ListPagination page={list.page} pages={list.pages} base="/admin/stores/" params={params} />
    </>
  );
}
