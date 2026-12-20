import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { requireAdmin } from "@/lib/auth/viewer";
import { can } from "@/lib/auth/permissions";
import { PUBLIC_ID_PATTERN } from "@/lib/ids";
import { dateToLocalInput } from "@/lib/time/zoned";
import { getVerificationRules } from "@/features/settings/repository";
import { displayVerificationState, successRate } from "@/features/verification/rules";
import { verificationHistory } from "@/features/admin/verifications/queries";
import { METHOD_LABELS, RESULT_LABELS } from "@/features/admin/verifications/constants";
import { oneParam, STATUS_LABELS } from "@/features/admin/catalog/shared";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading, adminDate, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { RecordVerificationForm } from "@/components/admin/verification-forms";
import { VerificationBadge } from "@/components/ui/verification-badge";

export const metadata: Metadata = { title: "Coupon verification", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const timeFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" });

export default function CouponVerificationPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <CouponVerification params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CouponVerification({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const viewer = await requireAdmin("verification.record");
  const { id } = await params;
  if (!PUBLIC_ID_PATTERN.test(id)) notFound();
  const sp = await searchParams;
  const db = await getDb();
  const coupon = await col(db, "coupons").findOne({ offerId: id }, { projection: { code: 0, codeNormalized: 0 } });
  if (!coupon) notFound();
  const now = new Date();
  const [store, history, rules] = await Promise.all([
    col(db, "stores").findOne({ _id: coupon.storeId }, { projection: { name: 1, slug: 1, status: 1, websiteUrl: 1 } }),
    verificationHistory(db, coupon._id),
    getVerificationRules(db),
  ]);
  const v = coupon.verification;
  const state = displayVerificationState(v, coupon.expiresAt, now, rules);
  const rate = successRate(v.successCount, v.failureCount, rules);

  return (
    <>
      <AdminHeading
        title={coupon.title}
        description={`${store?.name ?? "Unknown store"} · coupon ${coupon.offerId}`}
        back={{ href: "/admin/verifications/", label: "Verifications" }}
        action={
          can(viewer.role, "catalog.manage") ? (
            <Link href={`/admin/coupons/${coupon.offerId}/`} className={tableLink}>
              Edit the coupon
            </Link>
          ) : undefined
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="v-record" className="min-w-0 rounded-card border border-border bg-white p-4 sm:p-5">
          <h2 id="v-record" className="text-h3">
            Record a check
          </h2>
          <p className="mt-1 text-sm text-muted-strong">
            Only a check you made at the store&apos;s checkout, or a written confirmation from the merchant. Never record a check because the code appears on another site.
          </p>
          <div className="mt-4">
            <RecordVerificationForm key={history[0]?._id.toHexString() ?? "none"} initial={{ offer_id: coupon.offerId, verified_at: dateToLocalInput(now) }} />
          </div>
        </section>

        <aside className="flex min-w-0 flex-col gap-5">
          <section aria-labelledby="v-status" className="rounded-card border border-border bg-white p-4" data-testid="verification-summary">
            <h2 id="v-status" className="text-h3">
              Current status
            </h2>
            <div className="mt-2">
              <VerificationBadge state={state} />
            </div>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted-strong">Coupon status</dt>
              <dd>{STATUS_LABELS[coupon.status]}</dd>
              <dt className="text-muted-strong">Successful checks</dt>
              <dd>{v.successCount}</dd>
              <dt className="text-muted-strong">Failed checks</dt>
              <dd>{v.failureCount}</dd>
              <dt className="text-muted-strong">Last checked</dt>
              <dd>{adminDate(v.lastVerifiedAt)}</dd>
              <dt className="text-muted-strong">Success rate</dt>
              <dd>{rate ? `${rate.percent}% (${rate.successes} of ${rate.sample})` : `Shown from ${rules.minRecordsForSuccessRate} checks`}</dd>
              <dt className="text-muted-strong">Expires</dt>
              <dd>{adminDate(coupon.expiresAt)}</dd>
            </dl>
          </section>
        </aside>
      </div>

      <section aria-labelledby="v-history" className="mt-8 flex min-w-0 flex-col gap-3">
        <h2 id="v-history" className="text-h3">
          History
        </h2>
        {history.length ? (
          <ol className="flex flex-col gap-3" data-testid="verification-history">
            {history.map((r) => (
              <li key={r._id.toHexString()} className="rounded-card border border-border bg-white p-4 text-sm">
                <p className="font-medium text-heading">
                  {RESULT_LABELS[r.result]} · {METHOD_LABELS[r.source]}
                </p>
                <p className="text-muted-strong">
                  {timeFmt.format(r.verifiedAt)} ET{r.actorName ? ` · by ${r.actorName}` : ""}
                  {r.source === "community_checkout" ? ` · evidence ${r.evidenceStatus}` : ""}
                </p>
                {r.details ? <p className="mt-2 whitespace-pre-line break-words">{r.details}</p> : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-card border border-border bg-white p-4 text-sm text-muted-strong">No checks recorded yet. This coupon shows as unverified.</p>
        )}
      </section>
    </>
  );
}
