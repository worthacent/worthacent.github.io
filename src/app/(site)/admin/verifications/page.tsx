import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { can } from "@/lib/auth/permissions";
import { getVerificationRulesDoc } from "@/features/settings/repository";
import { QUEUE_REASON_LABELS, recentVerifications, verificationQueue } from "@/features/admin/verifications/queries";
import { METHOD_LABELS, RESULT_LABELS } from "@/features/admin/verifications/constants";
import { oneParam } from "@/features/admin/catalog/shared";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading, adminDate, cell, DataTable, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Verifications", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const QUEUE_SHOWN = 100;

export default function VerificationsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Verifications searchParams={searchParams} />
    </Suspense>
  );
}

async function Verifications({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireAdmin("verification.record");
  const sp = await searchParams;
  const db = await getDb();
  const rulesDoc = await getVerificationRulesDoc(db);
  const [queue, recent] = await Promise.all([verificationQueue(db, rulesDoc.rules), recentVerifications(db)]);
  const rules = rulesDoc.rules;

  return (
    <>
      <AdminHeading
        title="Verifications"
        description="Record checks you or a merchant actually made. Community votes only put a coupon in the queue; they never change its status."
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />

      <section aria-labelledby="v-queue" className="flex min-w-0 flex-col gap-3">
        <h2 id="v-queue" className="text-h3">
          Re-verification queue
        </h2>
        <p className="text-sm text-muted-strong">
          Live coupons whose last check failed, that {rules.recheckFailedVoteThreshold} or more people reported as not working since the last check, whose Verified status is older than{" "}
          {rules.staleAfterDays} days, or that were never checked.
        </p>
        {queue.truncated ? <Alert tone="info">Only the first {queue.scanned.toLocaleString("en-US")} live coupons were checked for this queue.</Alert> : null}
        {queue.rows.length ? (
          <DataTable caption="Coupons to re-verify" head={["Coupon", "Store", "Why", "Last checked", ""]} minWidth="48rem">
            {queue.rows.slice(0, QUEUE_SHOWN).map((r) => (
              <tr key={r.offerId}>
                <td className={cell}>{r.title}</td>
                <td className={cell}>{r.storeName}</td>
                <td className={cell}>
                  {r.reasons.map((x) => QUEUE_REASON_LABELS[x]).join(", ")}
                  {r.failedVotes ? <span className="text-muted"> ({r.failedVotes} recent “did not work”)</span> : null}
                </td>
                <td className={cell}>{adminDate(r.lastVerifiedAt)}</td>
                <td className={cell}>
                  <Link href={`/admin/verifications/${r.offerId}/`} className={tableLink}>
                    Record a check<span className="sr-only"> for {r.title}</span>
                  </Link>
                </td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <p className="rounded-card border border-border bg-white p-4 text-sm text-muted-strong">No live coupons need checking.</p>
        )}
        {queue.rows.length > QUEUE_SHOWN ? <p className="text-sm text-muted-strong">Showing the {QUEUE_SHOWN} most urgent of {queue.rows.length}.</p> : null}
      </section>

      <section aria-labelledby="v-recent" className="mt-8 flex min-w-0 flex-col gap-3">
        <h2 id="v-recent" className="text-h3">
          Recent records
        </h2>
        {recent.length ? (
          <DataTable caption="Recent verification records" head={["When", "Coupon", "Method", "Result", "By"]} minWidth="44rem">
            {recent.map((r) => (
              <tr key={r._id.toHexString()}>
                <td className={cell}>{adminDate(r.verifiedAt)}</td>
                <td className={cell}>
                  {r.offerId ? (
                    <Link href={`/admin/verifications/${r.offerId}/`} className={tableLink}>
                      {r.couponTitle}
                    </Link>
                  ) : (
                    "Deleted coupon"
                  )}
                </td>
                <td className={cell}>{METHOD_LABELS[r.source]}</td>
                <td className={cell}>{RESULT_LABELS[r.result]}</td>
                <td className={cell}>{r.actorName ?? "—"}</td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <p className="rounded-card border border-border bg-white p-4 text-sm text-muted-strong">No verification records yet.</p>
        )}
      </section>

      <section id="rules" aria-labelledby="v-rules" className="mt-8 flex min-w-0 flex-col gap-3">
        <h2 id="v-rules" className="text-h3">
          Verification rules
        </h2>
        {!rulesDoc.valid ? <Alert tone="warning">The saved rules could not be read, so the approved defaults (30, 3, 5) apply.</Alert> : null}
        <p className="text-sm text-muted-strong">
          Verified status lasts {rules.staleAfterDays} days; {rules.recheckFailedVoteThreshold} reports start a recheck; a success rate needs {rules.minRecordsForSuccessRate} checks.{" "}
          {can(viewer.role, "settings.manage") ? (
            <Link href="/admin/settings/" className={tableLink}>
              Change them in Settings
            </Link>
          ) : (
            "Administrators can change these in Settings."
          )}
        </p>
      </section>
    </>
  );
}
