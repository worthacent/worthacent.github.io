import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { loadCategoryOptions } from "@/features/admin/catalog/categories";
import { AccountLoading } from "@/components/account/account-page";
import { CategoryForm } from "@/components/admin/catalog-forms";
import { AdminHeading } from "@/components/admin/catalog-ui";

export const metadata: Metadata = { title: "Add a category", robots: { index: false, follow: false } };

export default function NewCategoryPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <NewCategory />
    </Suspense>
  );
}

async function NewCategory() {
  await requireAdmin("catalog.manage");
  const parents = (await loadCategoryOptions(await getDb())).filter((c) => !c.parentId).map((c) => ({ value: c.id, label: c.name }));
  return (
    <>
      <AdminHeading title="Add a category" back={{ href: "/admin/categories/", label: "Categories" }} />
      <CategoryForm initial={{ status: "draft", order: "0" }} parents={parents} hasChildren={false} />
    </>
  );
}
