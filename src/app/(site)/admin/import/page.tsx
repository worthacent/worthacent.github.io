import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/viewer";
import { can } from "@/lib/auth/permissions";
import { COLUMNS, IMPORT_ENTITIES } from "@/features/import/rows";
import { MAX_FILE_BYTES } from "@/features/import/load";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading, tableLink } from "@/components/admin/catalog-ui";
import { ImportForm } from "@/components/admin/import-form";

export const metadata: Metadata = { title: "Import and export", robots: { index: false, follow: false } };

const LABELS = { categories: "Categories", stores: "Stores", coupons: "Coupons", deals: "Deals" } as const;

export default function ImportPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <ImportExport />
    </Suspense>
  );
}

async function ImportExport() {
  const viewer = await requireAdmin("import.dry_run");
  const canCommit = can(viewer.role, "import.commit");
  return (
    <>
      <AdminHeading
        title="Import and export"
        description={
          canCommit
            ? "Check a file with a dry run, then commit it with your password. Reviews, verifications, votes and statistics are never imported."
            : "Check a file with a dry run. An administrator commits it. Reviews, verifications, votes and statistics are never imported."
        }
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <ImportForm canCommit={canCommit} maxMb={MAX_FILE_BYTES / 1024 / 1024} />
        </div>
        <aside className="flex min-w-0 flex-col gap-5">
          <section aria-labelledby="exp-title" className="rounded-card border border-border bg-white p-4">
            <h2 id="exp-title" className="text-h3">
              Export
            </h2>
            <p className="mt-1 text-sm text-muted-strong">
              CSV files in the import format. Catalog records only, never user data. Coupon codes are included only for published coupons. Each download is recorded in the audit log.
            </p>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {IMPORT_ENTITIES.map((e) => (
                <li key={e}>
                  {/* A file download, not a page: a plain link. */}
                  <a href={`/admin/export/${e}.csv`} className={tableLink} download>
                    Download {LABELS[e].toLowerCase()} (CSV)
                  </a>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="cols-title" className="rounded-card border border-border bg-white p-4">
            <h2 id="cols-title" className="text-h3">
              Columns
            </h2>
            {IMPORT_ENTITIES.map((e) => (
              <details key={e} className="mt-3 text-sm">
                <summary className="min-h-11 cursor-pointer py-2 font-medium text-heading">{LABELS[e]}</summary>
                <dl className="flex flex-col gap-1">
                  {COLUMNS[e].map((c) => (
                    <div key={c.name}>
                      <dt className="font-mono text-xs font-semibold break-all">
                        {c.name}
                        {c.required ? " (required)" : ""}
                      </dt>
                      <dd className="text-muted-strong">{c.description}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ))}
          </section>
        </aside>
      </div>
    </>
  );
}
