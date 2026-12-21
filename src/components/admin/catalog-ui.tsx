import Link from "next/link";
import type { ReactNode } from "react";
import { STATUS_LABELS } from "@/features/admin/catalog/shared";
import type { PublicationStatus } from "@/lib/db/model-helpers";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/form";
import { Pagination } from "@/components/ui/pagination";

/** Server-rendered building blocks of the catalog admin pages (Phase 8B). */

export const tableLink = "inline-flex min-h-6 items-center font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900";

export function AdminHeading({ title, description, action, back }: { title: string; description?: ReactNode; action?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6">
      {back ? (
        <Link href={back.href} className="inline-flex min-h-11 items-center text-sm font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900">
          ← {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-h1 break-words">{title}</h1>
          {description ? <p className="mt-1 text-body">{description}</p> : null}
        </div>
        {action}
      </div>
    </div>
  );
}

const SAVED: Record<string, string> = {
  created: "Created. It is live on the site only when its status is Published.",
  updated: "Changes saved. Public pages show them within a few seconds.",
  vote_flagged: "Vote set aside. It no longer counts in the public tallies or the recheck queue.",
  vote_restored: "Vote restored. It counts again.",
  stats_updated: "Daily statistics updated.",
  recorded: "Verification recorded. The coupon's status and public pages are updated within a few seconds.",
  merged: "Merged. The duplicate was disabled and its address now redirects here.",
  // Phase 8C (D-079).
  approved: "Approved and published. The contributor was notified.",
  rejected: "Rejected. The contributor can read your reason in their account.",
  removed: "Removed from the site. The reviewer can read your reason in their account.",
  dismissed: "Reports dismissed. The review stays published.",
  suspended: "Account suspended. Its sessions were ended and it cannot sign in.",
  reinstated: "Account reinstated. The person can sign in again.",
  signed_out: "All sessions of this account were ended.",
  role: "Role changed. The account was signed out everywhere so the new permissions apply at once.",
  role_2fa: "Role changed and the account was signed out. It must set up two-factor authentication before it can use the admin area.",
  activated: "Link activated. Outbound clicks in its scope now use it.",
  deactivated: "Link deactivated. Outbound clicks fall back to the merchant's own website.",
  uploaded: "Uploaded as a draft. It appears on the site only after it is published and chosen in a form.",
  published: "Published. Records that use this image now show it on the site.",
  unpublished: "Back to draft. Pages that used it show their placeholder again.",
  archived: "Archived. It can no longer be chosen in forms.",
  restored: "Restored as a draft.",
  deleted: "Deleted, with its files.",
  // Phase 8E (D-081).
  draft_deleted: "Draft deleted.",
  seo_saved: "Saved. The page uses these settings within a few seconds.",
  redirect_saved: "Redirect saved. It applies within a minute.",
  settings_saved: "Settings saved.",
};

export function SavedNotice({ saved }: { saved?: string }) {
  const message = saved ? SAVED[saved] : undefined;
  if (!message) return null;
  return (
    <Alert tone="success" live className="mb-6">
      {message}
    </Alert>
  );
}

const STATUS_TONE: Record<PublicationStatus, BadgeTone> = { published: "verified", draft: "neutral", disabled: "danger", pending_review: "info", rejected: "danger" };

export function StatusBadge({ status }: { status: PublicationStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABELS[status]}</Badge>;
}

export type FilterOption = { value: string; label: string };

/** A GET search form: filters live in the URL, so a filtered list can be bookmarked and shared with staff. */
export function FilterBar({ label, clearHref, search, selects }: { label: string; clearHref: string; search?: { name: string; label: string; value: string; placeholder?: string }; selects: { name: string; label: string; value: string; options: FilterOption[]; noAll?: boolean }[] }) {
  return (
    <form method="get" role="search" aria-label={label} className="mb-4 grid gap-3 rounded-card border border-border bg-white p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]">
      {search ? (
        <FormField id={`filter-${search.name}`} label={search.label}>
          {(a11y) => <Input {...a11y} type="search" name={search.name} defaultValue={search.value} placeholder={search.placeholder} maxLength={64} />}
        </FormField>
      ) : null}
      {selects.map((s) => (
        <FormField key={s.name} id={`filter-${s.name}`} label={s.label}>
          {(a11y) => (
            <Select {...a11y} name={s.name} defaultValue={s.value}>
              {s.noAll ? null : <option value="">All</option>}
              {s.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      ))}
      <div className="flex items-end gap-2">
        <button type="submit" className={buttonClasses("primary", "md")}>
          Filter
        </button>
        <Link href={clearHref} className={buttonClasses("ghost", "md")}>
          Clear
        </Link>
      </div>
    </form>
  );
}

export function ResultCount({ total, noun }: { total: number; noun: [string, string] }) {
  return (
    <p className="mb-3 text-sm text-muted-strong" role="status">
      {total.toLocaleString("en-US")} {total === 1 ? noun[0] : noun[1]}
    </p>
  );
}

export function ListPagination({ page, pages, base, params }: { page: number; pages: number; base: string; params: Record<string, string> }) {
  return (
    <div className="mt-4">
      <Pagination
        current={page}
        total={pages}
        hrefFor={(p) => {
          const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
          if (p > 1) q.set("page", String(p));
          const s = q.toString();
          return s ? `${base}?${s}` : base;
        }}
      />
    </div>
  );
}

/** Wide tables scroll inside their own box on small screens; the page itself never scrolls sideways. */
export function DataTable({ caption, head, children, minWidth = "44rem" }: { caption: string; head: string[]; children: ReactNode; minWidth?: string }) {
  return (
    <div className="relative overflow-x-auto rounded-card border border-border bg-white" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full text-left text-sm" style={{ minWidth }}>
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-border bg-bg-alt text-muted-strong">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-4 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );
}

export const cell = "px-4 py-2 align-top";

const dateFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "America/New_York" });
export const adminDate = (d: Date | undefined) => (d ? dateFmt.format(d) : "—");
