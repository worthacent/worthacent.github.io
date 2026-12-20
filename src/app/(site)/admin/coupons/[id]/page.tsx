import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { requireAdmin } from "@/lib/auth/viewer";
import { audienceOptions, occasionOptions, storeOptionsForForm } from "@/features/admin/catalog/form-options";
import { findCouponByOfferId } from "@/features/admin/catalog/offers";
import { oneParam } from "@/features/admin/catalog/shared";
import { couponValues } from "@/features/admin/catalog/values";
import { AccountLoading } from "@/components/account/account-page";
import { CouponForm } from "@/components/admin/catalog-forms";
import { adminDate, AdminHeading, SavedNotice, StatusBadge, tableLink } from "@/components/admin/catalog-ui";

export const metadata: Metadata = { title: "Edit coupon", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function EditCouponPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <EditCoupon params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const VERIFICATION = { verified: "Verified", unverified: "Not verified yet", failed: "Failed its last check" } as const;
const SOURCE = { admin: "staff", submission: "a community submission", merchant: "the merchant", import: "an import" } as const;

async function EditCoupon({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin("catalog.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const db = await getDb();
  const coupon = await findCouponByOfferId(db, id);
  if (!coupon) notFound();
  const [store, stores] = await Promise.all([col(db, "stores").findOne({ _id: coupon.storeId }, { projection: { slug: 1, name: 1, status: 1 } }), storeOptionsForForm(db)]);
  const v = coupon.verification;
  return (
    <>
      <AdminHeading
        title={coupon.title}
        back={{ href: "/admin/coupons/", label: "Coupons" }}
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge status={coupon.status} />
            <span className="text-muted-strong">
              Offer {coupon.offerId} · {store?.name ?? "Unknown store"} · added by {SOURCE[coupon.source]} · updated {adminDate(coupon.updatedAt)}
            </span>
            {coupon.status === "published" && store?.status === "published" ? (
              <Link href={`/store/${store.slug}/`} className={tableLink}>
                View the store page
              </Link>
            ) : null}
          </span>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <CouponForm
        key={coupon.updatedAt.toISOString()}
        initial={couponValues(coupon, store?.slug ?? "")}
        options={{ stores, occasions: occasionOptions(), audiences: audienceOptions() }}
        verification={
          <div className="rounded-control bg-bg-alt p-3 text-sm" data-testid="verification-summary">
            <p className="font-medium text-heading">Verification: {VERIFICATION[v.status]}</p>
            <p className="text-muted-strong">
              {v.successCount} successful and {v.failureCount} failed checks{v.lastVerifiedAt ? `, last on ${adminDate(v.lastVerifiedAt)}` : ""}. Set only by verification records, never by this form.{" "}
              <Link href={`/admin/verifications/${coupon.offerId}/`} className={tableLink}>
                Verification history and new checks
              </Link>
            </p>
          </div>
        }
      />
    </>
  );
}
