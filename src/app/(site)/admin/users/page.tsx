import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { ROLE_LABELS, ROLES } from "@/lib/auth/roles";
import { oneParam, parsePage } from "@/features/admin/catalog/shared";
import { listUsers } from "@/features/admin/users/repository";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, cell, DataTable, FilterBar, ListPagination, ResultCount, tableLink } from "@/components/admin/catalog-ui";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Users", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** User directory (Phase 8C, D-079). Staff with `users.view` only; emails are never exported. */
export default function AdminUsersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Users searchParams={searchParams} />
    </Suspense>
  );
}

const ROLE_FILTER = ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));
const STATUS_FILTER = [
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
];

async function Users({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("users.view");
  const sp = await searchParams;
  const params = { q: oneParam(sp.q, 100), role: oneParam(sp.role, 20), status: oneParam(sp.status, 20) };
  const list = await listUsers(await getDb(), { ...params, page: parsePage(sp.page) });
  return (
    <>
      <AdminHeading title="Users" description="Member and staff accounts, newest first. Search by name or email." />
      <FilterBar
        label="Filter users"
        clearHref="/admin/users/"
        search={{ name: "q", label: "Name or email", value: params.q }}
        selects={[
          { name: "role", label: "Role", value: params.role, options: ROLE_FILTER },
          { name: "status", label: "Status", value: params.status, options: STATUS_FILTER },
        ]}
      />
      <ResultCount total={list.total} noun={["account", "accounts"]} />
      {list.rows.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No accounts match" description="Change the search or filters." />
      ) : (
        <DataTable caption="Accounts, newest first" head={["Account", "Role", "Status", "Two-factor", "Joined"]}>
          {list.rows.map((u) => (
            <tr key={u.id}>
              <td className={cell}>
                <Link href={`/admin/users/${u.id}/`} className={tableLink}>
                  {u.name}
                </Link>
                <span className="mt-1 block break-all text-muted-strong">{u.email}</span>
              </td>
              <td className={cell}>{u.role === "user" ? <span className="text-muted-strong">Member</span> : <Badge tone="brand">{ROLE_LABELS[u.role]}</Badge>}</td>
              <td className={cell}>
                {u.status === "suspended" ? <Badge tone="danger">Suspended</Badge> : u.emailVerified ? <Badge tone="verified">Active</Badge> : <Badge>Email not confirmed</Badge>}
              </td>
              <td className={`${cell} text-muted-strong`}>{u.twoFactorEnabled ? "On" : "Off"}</td>
              <td className={`${cell} text-muted-strong`}>{adminDate(u.createdAt)}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <ListPagination page={list.page} pages={list.pages} base="/admin/users/" params={params} />
    </>
  );
}
