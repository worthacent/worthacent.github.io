import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { can } from "@/lib/auth/permissions";
import { requireAdmin } from "@/lib/auth/viewer";
import { parsePage } from "@/features/admin/catalog/shared";
import { auditActors, auditEntities, auditFilter, listAudit, parseAuditFilters, type AuditRow } from "@/features/admin/audit/queries";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading, cell, DataTable, ListPagination, ResultCount } from "@/components/admin/catalog-ui";
import { buttonClasses } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Audit log", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const timeFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" });

export default function AuditLogPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <AuditLog searchParams={searchParams} />
    </Suspense>
  );
}

function Changes({ row }: { row: AuditRow }) {
  const keys = [...new Set([...Object.keys(row.before ?? {}), ...Object.keys(row.after ?? {})])];
  if (!keys.length) return <span className="text-muted-strong">—</span>;
  const show = (v: unknown) => (v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v));
  return (
    <details>
      <summary className="inline-flex min-h-6 cursor-pointer items-center font-medium text-brand-700 underline underline-offset-2">
        {keys.length} {keys.length === 1 ? "field" : "fields"}
      </summary>
      <dl className="mt-2 grid max-w-xl gap-1 text-xs">
        {keys.map((k) => (
          <div key={k} className="rounded border border-border p-2">
            <dt className="font-medium text-heading">{k}</dt>
            <dd className="break-words">
              <span className="text-muted-strong">Before:</span> {show(row.before?.[k])}
            </dd>
            <dd className="break-words">
              <span className="text-muted-strong">After:</span> {show(row.after?.[k])}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

async function AuditLog({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireAdmin("audit.view_own");
  const all = can(viewer.role, "audit.view_all");
  const sp = await searchParams;
  const f = parseAuditFilters(sp);
  const db = await getDb();
  const filter = auditFilter(f, all ? null : viewer.userId);
  const page = parsePage(sp.page);
  const [list, actors, entities] = await Promise.all([listAudit(db, filter, page), all ? auditActors(db) : Promise.resolve([]), auditEntities(db, all ? {} : auditFilter({ ...f, entity: "" }, viewer.userId))]);
  const params = { actor: f.actor, action: f.action, entity: f.entity, entity_id: f.entityId, from: f.from, to: f.to };
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return (
    <>
      <AdminHeading
        title="Audit log"
        description={all ? "Every staff action, newest first. Entries cannot be edited or deleted." : "Your own staff actions, newest first. Entries cannot be edited or deleted."}
        action={
          all ? (
            <a href={`/admin/audit-logs/export/${query ? `?${query}` : ""}`} className={buttonClasses("outline", "md")} download>
              Download CSV
            </a>
          ) : undefined
        }
      />
      <form method="get" role="search" aria-label="Filter the audit log" className="mb-4 grid gap-3 rounded-card border border-border bg-white p-4 sm:grid-cols-2 xl:grid-cols-3">
        {all ? (
          <FormField id="audit-actor" label="Staff member">
            {(a11y) => (
              <Select {...a11y} name="actor" defaultValue={f.actor}>
                <option value="">Everyone</option>
                {actors.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        ) : null}
        <FormField id="audit-action" label="Action" hint='Exact, e.g. store.update, or a prefix ending in ".", e.g. store.'>
          {(a11y) => <Input {...a11y} name="action" defaultValue={f.action} maxLength={80} spellCheck={false} autoCapitalize="none" />}
        </FormField>
        <FormField id="audit-entity" label="Record type">
          {(a11y) => (
            <Select {...a11y} name="entity" defaultValue={f.entity}>
              <option value="">All</option>
              {entities.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField id="audit-entity-id" label="Record ID">
          {(a11y) => <Input {...a11y} name="entity_id" defaultValue={f.entityId} maxLength={64} spellCheck={false} autoCapitalize="none" />}
        </FormField>
        <FormField id="audit-from" label="From (date)">
          {(a11y) => <Input {...a11y} type="date" name="from" defaultValue={f.from} />}
        </FormField>
        <FormField id="audit-to" label="To (date)">
          {(a11y) => <Input {...a11y} type="date" name="to" defaultValue={f.to} />}
        </FormField>
        <div className="flex items-end gap-2">
          <button type="submit" className={buttonClasses("primary", "md")}>
            Filter
          </button>
          <a href="/admin/audit-logs/" className={buttonClasses("ghost", "md")}>
            Clear
          </a>
        </div>
      </form>
      <ResultCount total={list.total} noun={["entry", "entries"]} />
      {list.rows.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No entries" description="No audit entry matches these filters." />
      ) : (
        <DataTable caption="Audit entries, newest first" head={["When", "Who", "Action", "Record", "Changes"]} minWidth="52rem">
          {list.rows.map((r) => (
            <tr key={r.id} data-testid="audit-row">
              <td className={`${cell} whitespace-nowrap`}>
                <time dateTime={r.createdAt.toISOString()}>{timeFmt.format(r.createdAt)}</time>
              </td>
              <td className={cell}>{r.actor}</td>
              <td className={cell}>
                <code className="text-xs">{r.action}</code>
              </td>
              <td className={`${cell} break-all`}>
                {r.entity} <span className="text-xs text-muted-strong">{r.entityId}</span>
              </td>
              <td className={cell}>
                <Changes row={r} />
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <ListPagination page={page} pages={list.pages} base="/admin/audit-logs/" params={params} />
    </>
  );
}
