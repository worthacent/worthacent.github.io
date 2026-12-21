import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { getDbEnv } from "@/lib/env";
import { can } from "@/lib/auth/permissions";
import { analyticsReady } from "@/lib/auth/readiness";
import { requireAdmin } from "@/lib/auth/viewer";
import { getVerificationRules } from "@/features/settings/repository";
import { parsePeriod, REPORT_PERIODS, reportWindow } from "@/features/analytics/days";
import { catalogReport, clickReport, EXPIRY_WINDOW_DAYS, historyReport, verificationReport, type ExpiryRow, type TopRow } from "@/features/analytics/reports";
import { oneParam } from "@/features/admin/catalog/shared";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading, adminDate, cell, DataTable, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { ColumnChart, Figure, figureGrid, formatNumber, ReportSection, ShareBar } from "@/components/admin/report-ui";
import { RollupForm } from "@/components/admin/report-forms";
import { buttonClasses } from "@/components/ui/button";
import { FormField, Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Reports", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const timeFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" });
const dayFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const monthFmt = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
const asDate = (day: string) => new Date(`${day}T12:00:00Z`);
const shortDay = (day: string) => dayFmt.format(asDate(day));
const monthLabel = (m: string) => monthFmt.format(asDate(`${m}-01`));
const pct = (n: number | null) => (n === null ? "—" : `${n}%`);

export default function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

function TopTable({ caption, rows, linkable, testId }: { caption: string; rows: TopRow[]; linkable: boolean; testId: string }) {
  if (!rows.length) return <p className="rounded-card border border-border bg-white p-4 text-sm text-muted-strong">No clicks in this period.</p>;
  const max = rows[0]?.clicks ?? 0;
  return (
    <div data-testid={testId}>
      <DataTable caption={caption} head={["", "Clicks", "To an affiliate link"]} minWidth="28rem">
        {rows.map((r) => (
          <tr key={r.id} className="border-t border-border">
            <td className={cell}>
              {linkable && r.href ? (
                <Link href={r.href} className={tableLink}>
                  {r.name}
                </Link>
              ) : (
                <span className="font-medium text-heading">{r.name}</span>
              )}
              {r.secondary ? <span className="block text-xs text-muted-strong">{r.secondary}</span> : null}
              <ShareBar value={r.clicks} max={max} />
            </td>
            <td className={`${cell} tabular-nums`}>{formatNumber(r.clicks)}</td>
            <td className={`${cell} tabular-nums`}>{formatNumber(r.affiliate)}</td>
          </tr>
        ))}
      </DataTable>
    </div>
  );
}

function ExpiryTable({ caption, rows, total, linkable, empty, testId }: { caption: string; rows: ExpiryRow[]; total: number; linkable: boolean; empty: string; testId: string }) {
  if (!rows.length) return <p className="rounded-card border border-border bg-white p-4 text-sm text-muted-strong">{empty}</p>;
  return (
    <div data-testid={testId}>
      <DataTable caption={caption} head={["Offer", "Type", "Store", "Ends"]} minWidth="36rem">
        {rows.map((r) => (
          <tr key={`${r.kind}-${r.id}`} className="border-t border-border">
            <td className={cell}>
              {linkable ? (
                <Link href={r.href} className={tableLink}>
                  {r.title}
                </Link>
              ) : (
                r.title
              )}
            </td>
            <td className={cell}>{r.kind === "coupon" ? "Coupon" : "Deal"}</td>
            <td className={cell}>{r.storeName}</td>
            <td className={cell}>{adminDate(r.expiresAt)}</td>
          </tr>
        ))}
      </DataTable>
      {total > rows.length ? (
        <p className="mt-2 text-sm text-muted-strong">
          Showing {rows.length} of {formatNumber(total)}.
        </p>
      ) : null}
    </div>
  );
}

async function Reports({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireAdmin("dashboard.view_content");
  const sp = await searchParams;
  const period = parsePeriod(oneParam(sp.period, 3));
  const db = await getDb();
  const now = new Date();
  const retentionDays = getDbEnv().CLICK_EVENT_RETENTION_DAYS;
  const window = reportWindow(period, retentionDays, now);
  const [rules, ready] = await Promise.all([getVerificationRules(db), analyticsReady(db)]);
  const [clicks, verification, catalog, history] = await Promise.all([
    clickReport(db, window),
    verificationReport(db, rules, { weeks: 12, feedbackSince: window.since, now }),
    catalogReport(db, now),
    historyReport(db, ready),
  ]);
  const catalogLinks = can(viewer.role, "catalog.manage");
  const affiliateLinks = can(viewer.role, "affiliate.manage");
  const verifyLinks = can(viewer.role, "verification.record");
  const periodText = `${shortDay(window.from)} to ${shortDay(window.to)}`;

  return (
    <>
      <AdminHeading
        title="Reports"
        description={
          <>
            Counted from the database as of {timeFmt.format(now)} Eastern. Nothing is estimated. Days are Eastern Time calendar days; today is still in progress.
          </>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />

      <form method="get" action="/admin/reports/" className="mt-4 flex flex-wrap items-end gap-3 rounded-card border border-border bg-white p-4" aria-label="Report period">
        <FormField id="report-period" label="Period">
          {(a11y) => (
            <Select {...a11y} name="period" defaultValue={String(period)}>
              {REPORT_PERIODS.map((p) => (
                <option key={p} value={p}>
                  Last {p} days
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <button type="submit" className={buttonClasses("primary", "md")}>
          Show
        </button>
        <p className="text-sm text-muted-strong" data-testid="report-window">
          {periodText}
          {window.limitedByRetention ? ` (click records are kept ${retentionDays} days)` : ""}
        </p>
      </form>

      <ReportSection
        id="clicks"
        title="Outbound clicks"
        description={
          <p>
            A click is someone leaving for a store from a coupon, a deal or a store page. It is not a purchase: no sale, conversion or commission data exists, because no affiliate network is
            connected. Click records hold no IP address or browser details and are deleted after {retentionDays} days.
          </p>
        }
      >
        <dl className={figureGrid}>
          <Figure label="All clicks" value={clicks.total} testId="clicks-total" />
          <Figure label="Coupon reveals" value={clicks.byType.coupon_reveal} testId="clicks-coupon" />
          <Figure label="Deal clicks" value={clicks.byType.deal_out} testId="clicks-deal" />
          <Figure label="Store visits" value={clicks.byType.store_visit} testId="clicks-store" />
          <Figure label="To an affiliate link" value={clicks.affiliate} hint={`${formatNumber(clicks.direct)} went to the store's own page`} testId="clicks-affiliate" />
          <Figure
            label="Distinct browsers, counted per day"
            value={clicks.distinctDaily}
            hint={`The same browser on two days counts twice. ${formatNumber(clicks.withoutKey)} click${clicks.withoutKey === 1 ? "" : "s"} had no browser key and are not in this figure.`}
            testId="clicks-distinct"
          />
        </dl>

        <h3 className="mt-6 mb-2 text-sm font-semibold text-heading">Clicks per day</h3>
        <ColumnChart points={clicks.daily.map((d, i) => ({ label: shortDay(d.day), value: d.coupon_reveal + d.deal_out + d.store_visit, tick: i === 0 || i === clicks.daily.length - 1 ? shortDay(d.day) : undefined }))} unit={["click", "clicks"]} />
        <details className="rounded-card border border-border bg-white p-3">
          <summary className="inline-flex min-h-6 cursor-pointer items-center text-sm font-medium text-brand-700 underline underline-offset-2">Daily numbers ({clicks.daily.length} days)</summary>
          <div className="mt-3">
            <DataTable caption={`Clicks per day, ${periodText}`} head={["Day", "Coupon reveals", "Deal clicks", "Store visits", "All"]} minWidth="32rem">
              {clicks.daily.map((d) => (
                <tr key={d.day} className="border-t border-border">
                  <td className={cell}>{shortDay(d.day)}</td>
                  <td className={`${cell} tabular-nums`}>{formatNumber(d.coupon_reveal)}</td>
                  <td className={`${cell} tabular-nums`}>{formatNumber(d.deal_out)}</td>
                  <td className={`${cell} tabular-nums`}>{formatNumber(d.store_visit)}</td>
                  <td className={`${cell} tabular-nums font-medium`}>{formatNumber(d.coupon_reveal + d.deal_out + d.store_visit)}</td>
                </tr>
              ))}
            </DataTable>
          </div>
        </details>

        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="min-w-0">
            <h3 className="mb-2 text-sm font-semibold text-heading">Merchants</h3>
            <TopTable caption="Most clicked merchants" rows={clicks.topStores} linkable={catalogLinks} testId="top-stores" />
          </div>
          <div className="min-w-0">
            <h3 className="mb-2 text-sm font-semibold text-heading">Coupons</h3>
            <TopTable caption="Most revealed coupons" rows={clicks.topCoupons} linkable={catalogLinks} testId="top-coupons" />
          </div>
          <div className="min-w-0">
            <h3 className="mb-2 text-sm font-semibold text-heading">Deals</h3>
            <TopTable caption="Most clicked deals" rows={clicks.topDeals} linkable={catalogLinks} testId="top-deals" />
          </div>
          <div className="min-w-0">
            <h3 className="mb-2 text-sm font-semibold text-heading">Affiliate links</h3>
            <TopTable caption="Most used affiliate links (merchant and network)" rows={clicks.topAffiliateLinks} linkable={affiliateLinks} testId="top-affiliate" />
          </div>
        </div>
      </ReportSection>

      <ReportSection
        id="verification"
        title="Verification"
        description={
          <p>
            Checks recorded by staff (checkout tests and merchant confirmations) and accepted community checkout evidence. Shopper votes are not checks and are counted separately below. A
            coupon counts as verified for {rules.staleAfterDays} days after its last successful check; a success rate is shown from {rules.minRecordsForSuccessRate} checks.
          </p>
        }
        action={
          verifyLinks ? (
            <Link href="/admin/verifications/" className={`${tableLink} text-sm`}>
              Open the recheck queue
            </Link>
          ) : undefined
        }
      >
        <dl className={figureGrid}>
          <Figure label="Live coupons" value={verification.live.total} testId="live-coupons" />
          <Figure label="Verified now" value={verification.live.verified} hint={`Successful check in the last ${rules.staleAfterDays} days`} testId="live-verified" />
          <Figure label="Verification out of date" value={verification.live.stale} testId="live-stale" />
          <Figure label="Last check failed" value={verification.live.failed} testId="live-failed" />
          <Figure label="Never checked" value={verification.live.unverified} testId="live-unverified" />
          <Figure label="With a success rate" value={verification.live.withRate} hint={`At least ${rules.minRecordsForSuccessRate} checks`} testId="live-with-rate" />
          <Figure label="Checks recorded, all time" value={verification.totalRecords} testId="checks-total" />
        </dl>

        <h3 className="mt-6 mb-2 text-sm font-semibold text-heading">Checks per week, last 12 weeks</h3>
        <ColumnChart
          points={verification.weeks.map((w, i) => ({ label: `Week of ${shortDay(w.week)}`, value: w.success + w.failure, tick: i % 3 === 0 ? shortDay(w.week) : undefined }))}
          unit={["check", "checks"]}
        />
        <div data-testid="weekly-checks">
          <DataTable caption="Checks per week (weeks start on Monday)" head={["Week of", "Worked", "Did not work", "Staff test", "Merchant", "Community evidence"]} minWidth="40rem">
            {verification.weeks.map((w) => (
              <tr key={w.week} className="border-t border-border">
                <td className={cell}>{shortDay(w.week)}</td>
                <td className={`${cell} tabular-nums`}>{formatNumber(w.success)}</td>
                <td className={`${cell} tabular-nums`}>{formatNumber(w.failure)}</td>
                <td className={`${cell} tabular-nums`}>{formatNumber(w.admin)}</td>
                <td className={`${cell} tabular-nums`}>{formatNumber(w.merchant)}</td>
                <td className={`${cell} tabular-nums`}>{formatNumber(w.community)}</td>
              </tr>
            ))}
          </DataTable>
        </div>

        <h3 className="mt-6 mb-2 text-sm font-semibold text-heading">Shopper feedback, {periodText}</h3>
        <dl className={figureGrid}>
          <Figure label="Said it worked" value={verification.feedback.worked} testId="feedback-worked" />
          <Figure label="Said it did not work" value={verification.feedback.failed} testId="feedback-failed" />
          <Figure label="Set aside by staff" value={verification.feedback.flagged} hint="Not counted anywhere" testId="feedback-flagged" />
          <Figure label="Coupons with feedback" value={verification.feedback.coupons} testId="feedback-coupons" />
        </dl>
      </ReportSection>

      <ReportSection id="expiry" title="Expiry" description={<p>Live offers that end in the next {EXPIRY_WINDOW_DAYS} days, and published offers that ended in the last {EXPIRY_WINDOW_DAYS}. Ended offers leave the site automatically; they are never shown as active.</p>}>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="min-w-0">
            <h3 className="mb-2 text-sm font-semibold text-heading">Ending soon ({formatNumber(catalog.expiringSoonTotal)})</h3>
            <ExpiryTable caption={`Offers ending in the next ${EXPIRY_WINDOW_DAYS} days`} rows={catalog.expiringSoon} total={catalog.expiringSoonTotal} linkable={catalogLinks} empty="Nothing ends in the next 30 days." testId="expiring-soon" />
          </div>
          <div className="min-w-0">
            <h3 className="mb-2 text-sm font-semibold text-heading">Recently ended ({formatNumber(catalog.recentlyExpiredTotal)})</h3>
            <ExpiryTable caption={`Offers that ended in the last ${EXPIRY_WINDOW_DAYS} days`} rows={catalog.recentlyExpired} total={catalog.recentlyExpiredTotal} linkable={catalogLinks} empty="Nothing ended in the last 30 days." testId="recently-expired" />
          </div>
        </div>
      </ReportSection>

      <ReportSection
        id="discounts"
        title="Discounts"
        description={<p>The discounts stated on live coupons, as entered by staff. Coupons without a stated value are not included in the averages.</p>}
      >
        <dl className={figureGrid}>
          <Figure label="Average percent off" value={pct(catalog.discounts.averagePercent)} hint={`${formatNumber(catalog.discounts.percentSample)} live percent-off coupons`} testId="discount-average" />
          <Figure label="Median percent off" value={pct(catalog.discounts.medianPercent)} testId="discount-median" />
          <Figure label="Largest percent off" value={pct(catalog.discounts.bestPercent)} testId="discount-best" />
          <Figure label="Dollar-off coupons" value={catalog.discounts.amountSample} hint={`${formatNumber(catalog.discounts.noDiscountValue)} without a stated value`} testId="discount-amount" />
        </dl>
        <h3 className="mt-6 mb-2 text-sm font-semibold text-heading">Coupons added per month</h3>
        <ColumnChart points={catalog.monthly.map((m, i) => ({ label: monthLabel(m.month), value: m.added, tick: i % 3 === 0 ? monthLabel(m.month) : undefined }))} unit={["coupon", "coupons"]} />
        <div data-testid="monthly-coupons">
          <DataTable caption="Coupons added per month that are still published (including ended ones)" head={["Month", "Added", "Percent-off coupons", "Average percent off"]} minWidth="32rem">
            {catalog.monthly.map((m) => (
              <tr key={m.month} className="border-t border-border">
                <td className={cell}>{monthLabel(m.month)}</td>
                <td className={`${cell} tabular-nums`}>{formatNumber(m.added)}</td>
                <td className={`${cell} tabular-nums`}>{formatNumber(m.percentSample)}</td>
                <td className={`${cell} tabular-nums`}>{pct(m.averagePercent)}</td>
              </tr>
            ))}
          </DataTable>
        </div>
      </ReportSection>

      <ReportSection
        id="history"
        title="Long-term history"
        description={
          <p>
            Daily totals kept after the click records are deleted. Click totals are counted for whole days; the number of live and verified coupons is a snapshot taken when the statistics are
            updated, so a day without an update has no snapshot. Nothing is filled in for missing days.
          </p>
        }
        action={history.lastComputedAt ? <p className="text-sm text-muted-strong">Last updated {timeFmt.format(history.lastComputedAt)} Eastern</p> : undefined}
      >
        {!history.available ? (
          <EmptyState title="Not available yet" description="Long-term history needs a database update that has not been applied. The figures above are complete without it." headingLevel={3} />
        ) : (
          <>
            {history.months.length ? (
              <div data-testid="history-months">
                <DataTable caption="Totals per month" head={["Month", "Days counted", "Clicks", "To an affiliate link", "Days with a snapshot", "Live coupons (average)", "Verified coupons (average)"]} minWidth="48rem">
                  {history.months.map((m) => (
                    <tr key={m.month} className="border-t border-border">
                      <td className={cell}>{monthLabel(m.month)}</td>
                      <td className={`${cell} tabular-nums`}>{m.countedDays}</td>
                      <td className={`${cell} tabular-nums`}>{formatNumber(m.clicks)}</td>
                      <td className={`${cell} tabular-nums`}>{formatNumber(m.affiliate)}</td>
                      <td className={`${cell} tabular-nums`}>{m.snapshotDays}</td>
                      <td className={`${cell} tabular-nums`}>{m.avgLiveCoupons ?? "—"}</td>
                      <td className={`${cell} tabular-nums`}>{m.avgVerifiedCoupons ?? "—"}</td>
                    </tr>
                  ))}
                </DataTable>
              </div>
            ) : (
              <EmptyState title="No daily totals yet" description="They appear after the statistics are updated for the first time." headingLevel={3} />
            )}
            {can(viewer.role, "settings.manage") ? (
              <div className="mt-4 max-w-2xl rounded-card border border-border bg-white p-4 text-sm">
                <p className="mb-3 text-muted-strong">
                  Normally updated once a day by the server&apos;s scheduled command (npm run data:rollup-stats). Updating now recounts the last 7 complete days and takes today&apos;s snapshot (the scheduled command also fills in older days whose click records still
                  exist). It is safe to repeat.
                </p>
                <RollupForm />
              </div>
            ) : null}
          </>
        )}
      </ReportSection>
    </>
  );
}
