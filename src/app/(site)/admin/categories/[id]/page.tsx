import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { requireAdmin } from "@/lib/auth/viewer";
import { findCategory, loadCategoryOptions } from "@/features/admin/catalog/categories";
import { oneParam } from "@/features/admin/catalog/shared";
import { categoryValues } from "@/features/admin/catalog/values";
import { categoryPath } from "@/features/directory/seo";
import { AccountLoading } from "@/components/account/account-page";
import { CategoryForm } from "@/components/admin/catalog-forms";
import { adminDate, AdminHeading, SavedNotice, StatusBadge, tableLink } from "@/components/admin/catalog-ui";

export const metadata: Metadata = { title: "Edit category", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function EditCategoryPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <EditCategory params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditCategory({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin("catalog.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const db = await getDb();
  const category = await findCategory(db, id);
  if (!category) notFound();
  const [all, children] = await Promise.all([loadCategoryOptions(db), col(db, "categories").countDocuments({ parentId: category._id })]);
  const parent = category.parentId ? all.find((c) => c.id === category.parentId!.toHexString()) : undefined;
  const parents = all.filter((c) => !c.parentId && c.id !== id).map((c) => ({ value: c.id, label: c.name }));
  return (
    <>
      <AdminHeading
        title={category.name}
        back={{ href: "/admin/categories/", label: "Categories" }}
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge status={category.status} />
            <span className="text-muted-strong">
              {parent ? `Subcategory of ${parent.name} · ` : children ? `${children} ${children === 1 ? "subcategory" : "subcategories"} · ` : ""}Updated {adminDate(category.updatedAt)}
            </span>
            {category.status === "published" && (!parent || parent.status === "published") ? (
              <Link href={categoryPath(category.slug, parent?.slug)} className={tableLink}>
                View the category page
              </Link>
            ) : null}
          </span>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <CategoryForm key={category.updatedAt.toISOString()} initial={categoryValues(category)} parents={parents} hasChildren={children > 0} />
    </>
  );
}
