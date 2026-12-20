import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { audienceOptions, categoryOptionsForForm, labelOptions, occasionOptions, storeOptionsForForm } from "@/features/admin/catalog/form-options";
import { oneParam } from "@/features/admin/catalog/shared";
import { AccountLoading } from "@/components/account/account-page";
import { DealForm } from "@/components/admin/catalog-forms";
import { mediaPickerData } from "@/features/media/picker";
import { AdminHeading } from "@/components/admin/catalog-ui";

export const metadata: Metadata = { title: "Add a deal", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function NewDealPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <NewDeal searchParams={searchParams} />
    </Suspense>
  );
}

async function NewDeal({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("catalog.manage");
  const store = oneParam((await searchParams).store, 100);
  const db = await getDb();
  const [stores, categories, images] = await Promise.all([storeOptionsForForm(db), categoryOptionsForForm(db), mediaPickerData(db, "deal_image")]);
  return (
    <>
      <AdminHeading title="Add a deal" back={{ href: "/admin/deals/", label: "Deals" }} description="Enter prices exactly as the merchant shows them. Never guess a price or a date." />
      <DealForm
        initial={{ status: "draft", ...(stores.some((s) => s.value === store) ? { store_slug: store } : {}) }}
        options={{ stores, categories, labels: labelOptions(), occasions: occasionOptions(), audiences: audienceOptions() }}
        images={images?.options}
      />
    </>
  );
}
