import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { categoryStoreCounts, loadCategoryOptions, type CategoryOption } from "@/features/admin/catalog/categories";
import { AccountLoading } from "@/components/account/account-page";
import { MoveCategoryButtons } from "@/components/admin/catalog-forms";
import { AdminHeading, cell, DataTable, StatusBadge, tableLink } from "@/components/admin/catalog-ui";
import { CategoryIcon } from "@/components/admin/category-icon";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Categories", robots: { index: false, follow: false } };

export default function AdminCategoriesPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Categories />
    </Suspense>
  );
}

async function Categories() {
  await requireAdmin("catalog.manage");
  const db = await getDb();
  const [all, counts] = await Promise.all([loadCategoryOptions(db), categoryStoreCounts(db)]);
  const siblingsOf = (c: CategoryOption) => all.filter((o) => o.parentId === c.parentId);
  return (
    <>
      <AdminHeading
        title="Categories"
        description="Top-level categories and their subcategories, in display order. Move buttons change the order among siblings."
        action={
          <ButtonLink href="/admin/categories/new/" variant="primary">
            Add a category
          </ButtonLink>
        }
      />
      {all.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No categories yet" description="Add the first category." />
      ) : (
        <DataTable caption="Categories in display order; subcategories follow their parent" head={["Category", "Status", "Stores", "Order"]} minWidth="36rem">
          {all.map((c) => {
            const sib = siblingsOf(c);
            const i = sib.findIndex((s) => s.id === c.id);
            return (
              <tr key={c.id} data-testid={`category-row-${c.slug}`}>
                <td className={cell}>
                  <span className={`flex items-center gap-2 ${c.parentId ? "pl-6" : ""}`}>
                    <span className="flex size-6 shrink-0 items-center justify-center text-brand-700">
                      <CategoryIcon name={c.icon} className="size-4" />
                    </span>
                    <span>
                      {c.parentId ? <span className="sr-only">Subcategory of {c.parentName}: </span> : null}
                      <Link href={`/admin/categories/${c.id}/`} className={tableLink}>
                        {c.name}
                      </Link>
                      <span className="block text-xs text-muted-strong">{c.ref}</span>
                    </span>
                  </span>
                </td>
                <td className={cell}>
                  <StatusBadge status={c.status} />
                </td>
                <td className={`${cell} tabular-nums`}>{counts.get(c.id) ?? 0}</td>
                <td className={cell}>
                  <MoveCategoryButtons id={c.id} name={c.name} first={i === 0} last={i === sib.length - 1} />
                </td>
              </tr>
            );
          })}
        </DataTable>
      )}
    </>
  );
}
