import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { storeOptionsForForm } from "@/features/admin/catalog/form-options";
import { oneParam, parsePage } from "@/features/admin/catalog/shared";
import { listSubmissions } from "@/features/admin/moderation/repository";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, cell, DataTable, FilterBar, ListPagination, ResultCount, tableLink } from "@/components/admin/catalog-ui";
import { DecisionBadge } from "@/components/admin/moderation-ui";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Submissions", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Coupon and deal submissions (Phase 8C, D-079): every status, filterable; waiting items oldest first. */
export default function AdminSubmissionsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Submissions searchParams={searchParams} />
    </Suspense>
  );
}

const TYPE_FILTER = [
  { value: "coupon", label: "Coupons" },
  { value: "deal", label: "Hot deals" },
];
const STATUS_FILTER = [
  { value: "pending", label: "Waiting" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

async function Submissions({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("moderation.manage");
  const sp = await searchParams;
  // Default view: the waiting items. "all" shows every status.
  const rawStatus = oneParam(sp.status, 20);
  const params = { q: oneParam(sp.q, 80), type: oneParam(sp.type, 10), status: rawStatus || "pending", store: oneParam(sp.store, 100) };
  const db = await getDb();
  const [list, stores] = await Promise.all([
    listSubmissions(db, { ...params, status: params.status === "all" ? "" : params.status, page: parsePage(sp.page) }),
    storeOptionsForForm(db),
  ]);
  return (
    <>
      <AdminHeading
        title="Submissions"
        description="Coupons and hot deals sent by members. Open one to correct it, approve it or reject it with a reason. Approved coupons are published as not yet verified."
      />
      <FilterBar
        label="Filter submissions"
        clearHref="/admin/submissions/?status=all"
        search={{ name: "q", label: "Title", value: params.q }}
        selects={[
          { name: "status", label: "Status", value: params.status, options: [...STATUS_FILTER, { value: "all", label: "All statuses" }], noAll: true },
          { name: "type", label: "Type", value: params.type, options: TYPE_FILTER },
          { name: "store", label: "Store", value: params.store, options: stores },
        ]}
      />
      <ResultCount total={list.total} noun={["submission", "submissions"]} />
      {list.rows.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No submissions match" description={params.status === "pending" ? "Nothing is waiting for a decision." : "Change the filters."} />
      ) : (
        <DataTable caption={params.status === "pending" ? "Waiting submissions, oldest first" : "Submissions, newest first"} head={["Submission", "Store", "Status", "Submitted", "Decided"]}>
          {list.rows.map((s) => (
            <tr key={s.id}>
              <td className={cell}>
                <Link href={`/admin/submissions/${s.id}/`} className={tableLink}>
                  {s.title}
                </Link>
                <span className="mt-1 flex flex-wrap gap-1">
                  <Badge>{s.type === "deal" ? "Hot deal" : "Coupon"}</Badge>
                </span>
              </td>
              <td className={`${cell} text-muted-strong`}>{s.storeName}</td>
              <td className={cell}>
                <DecisionBadge status={s.status} />
              </td>
              <td className={`${cell} text-muted-strong`}>
                {adminDate(s.createdAt)}
                <span className="block">by {s.submittedBy}</span>
              </td>
              <td className={`${cell} text-muted-strong`}>{s.moderatedAt ? adminDate(s.moderatedAt) : "Not yet"}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <ListPagination page={list.page} pages={list.pages} base="/admin/submissions/" params={params} />
    </>
  );
}
