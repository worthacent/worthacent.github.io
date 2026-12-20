import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { audienceOptions, occasionOptions, storeOptionsForForm } from "@/features/admin/catalog/form-options";
import { oneParam } from "@/features/admin/catalog/shared";
import { AccountLoading } from "@/components/account/account-page";
import { CouponForm } from "@/components/admin/catalog-forms";
import { AdminHeading } from "@/components/admin/catalog-ui";

export const metadata: Metadata = { title: "Add a coupon", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function NewCouponPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <NewCoupon searchParams={searchParams} />
    </Suspense>
  );
}

async function NewCoupon({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("catalog.manage");
  const store = oneParam((await searchParams).store, 100);
  const stores = await storeOptionsForForm(await getDb());
  return (
    <>
      <AdminHeading title="Add a coupon" back={{ href: "/admin/coupons/", label: "Coupons" }} description="New coupons start as Not verified yet. Only enter what the merchant publishes." />
      <CouponForm
        initial={{ status: "draft", applies_to: "unknown", stacking: "unknown", ...(stores.some((s) => s.value === store) ? { store_slug: store } : {}) }}
        options={{ stores, occasions: occasionOptions(), audiences: audienceOptions() }}
      />
    </>
  );
}
