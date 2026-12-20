import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { categoryOptionsForForm } from "@/features/admin/catalog/form-options";
import { mediaPickerData } from "@/features/media/picker";
import { AccountLoading } from "@/components/account/account-page";
import { StoreForm } from "@/components/admin/catalog-forms";
import { AdminHeading } from "@/components/admin/catalog-ui";

export const metadata: Metadata = { title: "Add a store", robots: { index: false, follow: false } };

export default function NewStorePage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <NewStore />
    </Suspense>
  );
}

async function NewStore() {
  await requireAdmin("catalog.manage");
  const db = await getDb();
  const [categories, logos] = await Promise.all([categoryOptionsForForm(db), mediaPickerData(db, "logo")]);
  return (
    <>
      <AdminHeading title="Add a store" back={{ href: "/admin/stores/", label: "Merchants" }} description="New stores start as drafts unless you publish them. Offers are added from the coupon and deal pages." />
      <StoreForm initial={{ status: "draft" }} categories={categories} logos={logos?.options} />
    </>
  );
}
