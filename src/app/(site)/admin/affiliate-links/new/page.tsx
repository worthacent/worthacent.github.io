import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { STATUS_LABELS } from "@/features/admin/catalog/shared";
import { loadStoreOptions } from "@/features/admin/catalog/stores";
import { AccountLoading } from "@/components/account/account-page";
import { AffiliateLinkForm } from "@/components/admin/affiliate-forms";
import { AdminHeading } from "@/components/admin/catalog-ui";

export const metadata: Metadata = { title: "Add an affiliate link", robots: { index: false, follow: false } };

export default function NewAffiliateLinkPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <NewLink />
    </Suspense>
  );
}

async function NewLink() {
  await requireAdmin("affiliate.manage");
  const stores = (await loadStoreOptions(await getDb())).map((s) => ({ value: s.publicId, label: s.status === "published" ? s.name : `${s.name} (${STATUS_LABELS[s.status].toLowerCase()})` }));
  return (
    <>
      <AdminHeading title="Add an affiliate link" back={{ href: "/admin/affiliate-links/", label: "Affiliate links" }} />
      <AffiliateLinkForm initial={{ scope: "store", active: "true" }} stores={stores} merchantNote="The link must be on the merchant's own website or on an approved affiliate network host." />
    </>
  );
}
