import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SITE } from "@/config/site";
import { getDb } from "@/lib/db/client";
import { getDbEnv } from "@/lib/env";
import { can } from "@/lib/auth/permissions";
import { requireAdmin } from "@/lib/auth/viewer";
import { oneParam } from "@/features/admin/catalog/shared";
import { getVerificationRulesDoc } from "@/features/settings/repository";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { VerificationRulesForm } from "@/components/admin/verification-forms";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * Site settings (Phase 8E, D-081; PHASE_8_PLAN §2 "Site settings
 * (verification rules, retention)"): `settings.manage`. Values that come from
 * the server's environment are shown read-only; they change only with a
 * deployment, never from the browser.
 */
export default function AdminSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Settings searchParams={searchParams} />
    </Suspense>
  );
}

function Panel({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-8 flex min-w-0 flex-col gap-3 first:mt-0">
      <h2 id={id} className="text-h3">
        {title}
      </h2>
      {children}
    </section>
  );
}

async function Settings({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireAdmin("settings.manage");
  const sp = await searchParams;
  const db = await getDb();
  const rulesDoc = await getVerificationRulesDoc(db);
  const rules = rulesDoc.rules;
  const retentionDays = getDbEnv().CLICK_EVENT_RETENTION_DAYS;
  return (
    <>
      <AdminHeading title="Settings" description="Site-wide rules. Every change is recorded in the audit log." />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <Panel id="s-rules" title="Verification rules">
        <p className="text-sm text-muted-strong">How long a Verified status lasts, how many “didn't work” reports start a recheck, and how many checks a success rate needs. Public pages use the new values within a few seconds.</p>
        {!rulesDoc.valid ? <Alert tone="warning">The saved rules could not be read, so the approved defaults (30, 3, 5) apply.</Alert> : null}
        <div className="rounded-card border border-border bg-white p-4 sm:p-5">
          <VerificationRulesForm
            initial={{
              updated_at: rulesDoc.updatedAt?.toISOString() ?? "",
              stale_after_days: String(rules.staleAfterDays),
              recheck_failed_votes: String(rules.recheckFailedVoteThreshold),
              min_records: String(rules.minRecordsForSuccessRate),
            }}
          />
        </div>
      </Panel>
      <Panel id="s-retention" title="Data retention">
        <dl className="grid gap-2 rounded-card border border-border bg-white p-4 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
          <dt className="font-medium text-heading">Outbound click records</dt>
          <dd data-testid="click-retention">
            Deleted automatically after {retentionDays} days. Set by the server's CLICK_EVENT_RETENTION_DAYS setting; changing it needs a deployment and a database index update (npm run db:init).
          </dd>
          <dt className="font-medium text-heading">IP addresses</dt>
          <dd>Never stored. Rate limits and vote checks keep only keyed hashes that expire.</dd>
          <dt className="font-medium text-heading">Audit log</dt>
          <dd>Kept; entries cannot be edited or deleted in the app.</dd>
        </dl>
      </Panel>
      <Panel id="s-site" title="Site">
        <dl className="grid gap-2 rounded-card border border-border bg-white p-4 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
          <dt className="font-medium text-heading">Search engine indexing</dt>
          <dd>{SITE.indexable ? "On: search engines may index the site." : "Off until launch: every page asks search engines not to index it."}</dd>
        </dl>
        <ul className="flex flex-col gap-1 text-sm">
          {can(viewer.role, "homepage.manage") ? (
            <li>
              <Link href="/admin/homepage/" className={tableLink}>
                Homepage settings
              </Link>
            </li>
          ) : null}
          {can(viewer.role, "seo.manage") ? (
            <li>
              <Link href="/admin/seo/" className={tableLink}>
                SEO settings and redirects
              </Link>
            </li>
          ) : null}
        </ul>
      </Panel>
    </>
  );
}
