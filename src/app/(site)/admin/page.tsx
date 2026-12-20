import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { CLICK_WINDOW_DAYS, EXPIRING_WITHIN_DAYS, loadDashboard, type DashboardData } from "@/features/admin/dashboard";
import { AccountLoading, shortDate } from "@/components/account/account-page";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Admin dashboard", robots: { index: false, follow: false } };

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Dashboard />
    </Suspense>
  );
}

const num = new Intl.NumberFormat("en-US");
const timeFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" });
const link = "font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900";

const KIND = { coupon: "Coupon", deal: "Hot deal", review: "Review" } as const;

function Stat({ label, value, hint, testId }: { label: string; value: number; hint?: string; testId: string }) {
  return (
    <div className="rounded-card border border-border bg-white p-4">
      <dt className="text-sm text-muted-strong">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold text-heading tabular-nums" data-testid={testId}>
        {num.format(value)}
      </dd>
      {hint ? <dd className="mt-1 text-xs text-muted">{hint}</dd> : null}
    </div>
  );
}

function Section({ id, title, children, action }: { id: string; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-8">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="text-h3">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const grid = "grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-3";

async function Dashboard() {
  const viewer = await requireAdmin("dashboard.view");
  const data = await loadDashboard(await getDb(), viewer.role);
  return (
    <>
      <h1 className="text-h1">Dashboard</h1>
      <p className="mt-1 text-body">
        Live figures from the database, as of {timeFmt.format(data.generatedAt)} Eastern. Nothing here is estimated.
      </p>

      <Section
        id="moderation"
        title="Moderation"
        action={
          <Link href="/admin/moderation/" className={`${link} inline-flex min-h-11 items-center text-sm`}>
            Open the moderation queue
          </Link>
        }
      >
        <dl className={grid}>
          <Stat label="Coupon and deal submissions waiting" value={data.moderation.pendingSubmissions} testId="stat-pending-submissions" />
          <Stat label="Reviews waiting" value={data.moderation.pendingReviews} testId="stat-pending-reviews" />
        </dl>
      </Section>

      {data.content ? <ContentFigures content={data.content} /> : null}

      <Section id="attention" title="Needs attention">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
          <div className="rounded-card border border-border bg-white p-4">
            <h3 className="text-base font-semibold text-heading">Oldest items waiting for moderation</h3>
            {data.moderation.oldest.length ? (
              <ul className="mt-3 flex flex-col divide-y divide-border">
                {data.moderation.oldest.map((item) => (
                  <li key={`${item.kind}-${item.id}`} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <Badge tone="brand">{KIND[item.kind]}</Badge>
                    <span className="min-w-0 break-words text-heading">{item.title}</span>
                    <span className="text-muted-strong">
                      {item.storeName ? `${item.storeName} · ` : ""}
                      {shortDate(item.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState headingLevel={3} className="py-6" title="The queue is empty" description="New submissions and reviews appear here, oldest first." />
            )}
          </div>
          {data.content ? (
            <div className="rounded-card border border-border bg-white p-4">
              <h3 className="text-base font-semibold text-heading">Offers expiring within {EXPIRING_WITHIN_DAYS} days</h3>
              {data.content.expiring.length ? (
                <ul className="mt-3 flex flex-col divide-y divide-border">
                  {data.content.expiring.map((item) => (
                    <li key={`${item.kind}-${item.id}`} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                      <Badge tone="neutral">{item.kind === "coupon" ? "Coupon" : "Deal"}</Badge>
                      <span className="min-w-0 break-words text-heading">{item.title}</span>
                      <span className="text-muted-strong">
                        <Link href={`/store/${item.storeSlug}/`} className={`${link} inline-flex min-h-6 items-center`}>
                          {item.storeName}
                        </Link>{" "}
                        · ends {shortDate(item.expiresAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState headingLevel={3} className="py-6" title="Nothing expiring soon" description="Published offers that end within a week appear here." />
              )}
            </div>
          ) : null}
        </div>
      </Section>

      {data.activity ? <Activity items={data.activity} /> : null}
    </>
  );
}

function ContentFigures({ content }: { content: NonNullable<DashboardData["content"]> }) {
  return (
    <>
      <Section id="catalog" title="Catalog">
        <dl className={grid}>
          <Stat label="Published stores" value={content.publishedStores} testId="stat-stores" />
          <Stat label="Active coupons" value={content.activeCoupons} hint="Published, started and not expired." testId="stat-active-coupons" />
          <Stat
            label="Verified coupons"
            value={content.verifiedCoupons}
            hint={`Active, with a successful check in the last ${content.staleAfterDays} days.`}
            testId="stat-verified-coupons"
          />
          <Stat
            label="Coupons needing re-verification"
            value={content.staleVerifications}
            hint={`Verified before, but not in the last ${content.staleAfterDays} days.`}
            testId="stat-stale-coupons"
          />
          <Stat label="Expired coupons still published" value={content.expiredCoupons} hint="Shown publicly as expired." testId="stat-expired-coupons" />
          <Stat label="Active deals" value={content.activeDeals} testId="stat-active-deals" />
        </dl>
      </Section>
      <Section id="community" title="Community and traffic">
        <dl className={grid}>
          <Stat label="Registered members" value={content.registeredMembers} hint="Accounts with a confirmed email address." testId="stat-members" />
          <Stat label="Published reviews" value={content.approvedReviews} testId="stat-reviews" />
          <Stat
            label={`Outbound clicks, last ${CLICK_WINDOW_DAYS} days`}
            value={content.outboundClicks}
            hint="Coupon reveals, deal and store visits. Older clicks are deleted automatically."
            testId="stat-clicks"
          />
        </dl>
        <p className="mt-3 text-sm text-muted">Conversions and revenue are not shown: no affiliate network reports are connected.</p>
      </Section>
    </>
  );
}

const ACTION_LABELS: Record<string, string> = {
  "user.role_change": "Changed a role",
  "account.delete": "Deleted an account",
  "twofactor.enable": "Turned on two-factor authentication",
  "twofactor.disable": "Turned off two-factor authentication",
  "twofactor.recovery_codes.regenerate": "Created new recovery codes",
  "twofactor.reset": "Two-factor authentication reset (command line)",
  "store.create": "Added a store",
  "store.update": "Edited a store",
  "store.merge": "Merged a duplicate store",
  "category.create": "Added a category",
  "category.update": "Edited a category",
  "category.move": "Reordered a category",
  "coupon.create": "Added a coupon",
  "coupon.update": "Edited a coupon",
  "deal.create": "Added a deal",
  "deal.update": "Edited a deal",
  // Phase 8C (D-079).
  "submission.approve": "Approved a submission",
  "submission.reject": "Rejected a submission",
  "review.approve": "Approved a review",
  "review.reject": "Rejected a review",
  "review.remove": "Removed a review",
  "review.reports_dismiss": "Dismissed review reports",
  "user.suspend": "Suspended an account",
  "user.reinstate": "Reinstated an account",
  "user.sessions_revoke": "Signed an account out everywhere",
  "affiliate.create": "Added an affiliate link",
  "affiliate.update": "Edited an affiliate link",
  "affiliate.activate": "Activated an affiliate link",
  "affiliate.deactivate": "Deactivated an affiliate link",
};

function Activity({ items }: { items: DashboardData["activity"] & object }) {
  return (
    <Section id="activity" title="Recent staff activity">
      {items.length ? (
        <div className="overflow-x-auto rounded-card border border-border bg-white">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <caption className="sr-only">The 10 most recent audited actions, newest first</caption>
            <thead className="border-b border-border bg-bg-alt text-muted-strong">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">When</th>
                <th scope="col" className="px-4 py-2 font-medium">Who</th>
                <th scope="col" className="px-4 py-2 font-medium">What</th>
                <th scope="col" className="px-4 py-2 font-medium">Record</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2 whitespace-nowrap">{timeFmt.format(a.createdAt)}</td>
                  <td className="px-4 py-2">{a.actor}</td>
                  <td className="px-4 py-2">{ACTION_LABELS[a.action] ?? a.action}</td>
                  <td className="px-4 py-2 text-muted-strong">{a.entity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState className="rounded-card border border-border bg-white" title="No staff activity yet" description="Audited admin actions appear here." />
      )}
    </Section>
  );
}
