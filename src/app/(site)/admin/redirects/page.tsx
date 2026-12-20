import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { oneParam, parsePage } from "@/features/admin/catalog/shared";
import { listRedirects } from "@/features/redirects/repository";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, cell, DataTable, FilterBar, ListPagination, ResultCount, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Redirects", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function AdminRedirectsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Redirects searchParams={searchParams} />
    </Suspense>
  );
}

async function Redirects({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("seo.manage");
  const sp = await searchParams;
  const q = oneParam(sp.q, 64);
  const active = oneParam(sp.active, 3);
  const list = await listRedirects(await getDb(), { q, active: active === "yes" || active === "no" ? active : "", page: parsePage(sp.page) });
  return (
    <>
      <AdminHeading
        title="Redirects"
        description="Permanent redirects from old store, category, deal, article and author addresses. Slug changes and merges add them automatically; redirects are switched off, never deleted, so the history stays."
        action={
          <ButtonLink href="/admin/redirects/new/" variant="primary">
            Add a redirect
          </ButtonLink>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <FilterBar
        label="Filter redirects"
        clearHref="/admin/redirects/"
        search={{ name: "q", label: "Address contains", value: q }}
        selects={[{ name: "active", label: "State", value: active, options: [{ value: "yes", label: "Active" }, { value: "no", label: "Inactive" }] }]}
      />
      <ResultCount total={list.total} noun={["redirect", "redirects"]} />
      {list.rows.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No redirects" description={q || active ? "No redirect matches these filters." : "None yet. They appear when a published page changes address."} />
      ) : (
        <DataTable caption="Redirects, most recently changed first" head={["From", "To", "Type", "State", "Updated"]}>
          {list.rows.map((r) => (
            <tr key={r._id.toHexString()}>
              <td className={cell}>
                <Link href={`/admin/redirects/${r._id.toHexString()}/`} className={`${tableLink} break-all`}>
                  {r.fromPath}
                </Link>
              </td>
              <td className={`${cell} break-all`}>{r.toPath}</td>
              <td className={cell}>{r.statusCode}</td>
              <td className={cell}>{r.active ? <Badge tone="verified">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}</td>
              <td className={cell}>{adminDate(r.updatedAt)}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <ListPagination page={list.page} pages={list.pages} base="/admin/redirects/" params={{ q, active }} />
    </>
  );
}
