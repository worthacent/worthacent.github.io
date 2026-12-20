import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { storeOptionsForForm } from "@/features/admin/catalog/form-options";
import { oneParam, parsePage } from "@/features/admin/catalog/shared";
import { listReviews } from "@/features/admin/moderation/repository";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, cell, DataTable, FilterBar, ListPagination, ResultCount, tableLink } from "@/components/admin/catalog-ui";
import { DecisionBadge } from "@/components/admin/moderation-ui";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Reviews", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Store reviews (Phase 8C, D-079): every status, reported reviews, removal with a reason. */
export default function AdminReviewsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Reviews searchParams={searchParams} />
    </Suspense>
  );
}

const STATUS_FILTER = [
  { value: "pending", label: "Waiting" },
  { value: "approved", label: "Published" },
  { value: "rejected", label: "Rejected" },
  { value: "removed", label: "Removed" },
  { value: "reported", label: "Reported (published)" },
  { value: "all", label: "All statuses" },
];

async function Reviews({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("moderation.manage");
  const sp = await searchParams;
  const params = { q: oneParam(sp.q, 80), status: oneParam(sp.status, 20) || "pending", store: oneParam(sp.store, 100) };
  const reported = params.status === "reported";
  const db = await getDb();
  const [list, stores] = await Promise.all([
    listReviews(db, { q: params.q, store: params.store, status: reported ? "approved" : params.status === "all" ? "" : params.status, reported, page: parsePage(sp.page) }),
    storeOptionsForForm(db),
  ]);
  return (
    <>
      <AdminHeading title="Reviews" description="Member reviews of stores. Waiting reviews are oldest first; reported reviews show the most reported first." />
      <FilterBar
        label="Filter reviews"
        clearHref="/admin/reviews/?status=all"
        search={{ name: "q", label: "Title or text", value: params.q }}
        selects={[
          { name: "status", label: "Status", value: params.status, options: STATUS_FILTER, noAll: true },
          { name: "store", label: "Store", value: params.store, options: stores },
        ]}
      />
      <ResultCount total={list.total} noun={["review", "reviews"]} />
      {list.rows.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No reviews match" description={params.status === "pending" ? "Nothing is waiting for a decision." : "Change the filters."} />
      ) : (
        <DataTable caption="Reviews" head={["Review", "Store", "Status", "Reports", "Updated"]}>
          {list.rows.map((r) => (
            <tr key={r.id}>
              <td className={cell}>
                <Link href={`/admin/reviews/${r.id}/`} className={tableLink}>
                  {r.title}
                </Link>
                <span className="mt-1 block text-muted-strong">
                  {r.rating} of 5 · by {r.authorName}
                </span>
              </td>
              <td className={`${cell} text-muted-strong`}>{r.storeName}</td>
              <td className={cell}>
                <DecisionBadge status={r.status} />
              </td>
              <td className={cell}>{r.reportCount > 0 ? <Badge tone="danger">{r.reportCount} open</Badge> : <span className="text-muted-strong">None</span>}</td>
              <td className={`${cell} text-muted-strong`}>{adminDate(r.updatedAt)}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <ListPagination page={list.page} pages={list.pages} base="/admin/reviews/" params={params} />
    </>
  );
}
