import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { hasRole, ROLE_LABELS } from "@/lib/auth/roles";
import { requireViewer } from "@/lib/auth/viewer";
import { loadAccountOverview } from "@/features/accounts/overview";
import { AccountHeading, AccountLoading, shortDate } from "@/components/account/account-page";
import { ResendVerificationForm } from "@/components/account/auth-forms";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "My account", robots: { index: false, follow: false } };

export default function AccountPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const viewer = await requireViewer("/account/");
  const o = await loadAccountOverview(await getDb(), viewer.userId);
  const tiles = [
    { href: "/account/saved/", label: "Saved items", value: o.saved },
    { href: "/account/coupons/", label: "Coupons submitted", value: o.submissions.coupon.pending + o.submissions.coupon.approved + o.submissions.coupon.rejected, detail: `${o.submissions.coupon.pending} waiting · ${o.submissions.coupon.approved} published` },
    { href: "/account/deals/", label: "Deals submitted", value: o.submissions.deal.pending + o.submissions.deal.approved + o.submissions.deal.rejected, detail: `${o.submissions.deal.pending} waiting · ${o.submissions.deal.approved} published` },
    { href: "/account/reviews/", label: "Reviews", value: o.reviews.pending + o.reviews.approved + o.reviews.rejected, detail: `${o.reviews.pending} waiting · ${o.reviews.approved} published` },
    { href: "/account/notifications/", label: "Unread notifications", value: o.unread },
  ];
  return (
    <>
      <AccountHeading
        title={`Hi, ${viewer.name}`}
        description={
          <>
            {ROLE_LABELS[viewer.role]} since {shortDate(viewer.createdAt)}
          </>
        }
      />
      {!viewer.emailVerified ? (
        <Alert tone="warning" title="Confirm your email address" className="mb-6">
          You can contribute once your email address is confirmed.
          <div className="mt-3">
            <ResendVerificationForm />
          </div>
        </Alert>
      ) : null}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="block h-full rounded-card border border-border bg-white p-4 hover:border-brand-700 focus-visible:outline-2 focus-visible:outline-brand-500">
              <span className="block text-sm text-muted-strong">{t.label}</span>
              <span className="mt-1 block text-2xl font-bold text-heading">{t.value}</span>
              {t.detail ? <span className="mt-1 block text-sm text-muted-strong">{t.detail}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
      <Card className="mt-6">
        <h2 className="text-h3">Contribute</h2>
        <p className="mt-1 text-sm text-muted-strong">Every contribution is checked by a moderator before it appears on the site.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <ButtonLink href="/submit-coupon/" variant="outline">Submit a coupon</ButtonLink>
          <ButtonLink href="/submit-deal/" variant="outline">Add a hot deal</ButtonLink>
          <ButtonLink href="/submit-review/" variant="outline">Write a review</ButtonLink>
        </div>
      </Card>
      {hasRole(viewer.role, "moderator") ? (
        <Card className="mt-6">
          <h2 className="text-h3">Staff</h2>
          <div className="mt-3">
            <ButtonLink href="/admin/moderation/">Open the moderation queue</ButtonLink>
          </div>
        </Card>
      ) : null}
    </>
  );
}
