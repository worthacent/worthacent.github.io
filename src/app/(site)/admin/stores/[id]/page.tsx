import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { loadCategoryOptions } from "@/features/admin/catalog/categories";
import { categoryOptionsForForm } from "@/features/admin/catalog/form-options";
import { oneParam } from "@/features/admin/catalog/shared";
import { findStoreByPublicId, loadStoreOptions, storePath } from "@/features/admin/catalog/stores";
import { storeValues } from "@/features/admin/catalog/values";
import { col } from "@/lib/db/collections";
import { mediaPickerData } from "@/features/media/picker";
import { AccountLoading } from "@/components/account/account-page";
import { MergeStoreForm, StoreForm } from "@/components/admin/catalog-forms";
import { adminDate, AdminHeading, SavedNotice, StatusBadge, tableLink } from "@/components/admin/catalog-ui";

export const metadata: Metadata = { title: "Edit store", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function EditStorePage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <EditStore params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditStore({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin("catalog.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const db = await getDb();
  const store = await findStoreByPublicId(db, id);
  if (!store) notFound();
  const [categories, formCategories, stores, coupons, deals, redirectsHere, logos] = await Promise.all([
    loadCategoryOptions(db),
    categoryOptionsForForm(db),
    loadStoreOptions(db),
    col(db, "coupons").countDocuments({ storeId: store._id }),
    col(db, "deals").countDocuments({ storeId: store._id }),
    col(db, "redirects").countDocuments({ toPath: storePath(store.slug), active: true }),
    mediaPickerData(db, "logo", store.logoMediaId),
  ]);
  const targets = stores.filter((s) => s.publicId !== store.publicId && s.status !== "disabled").map((s) => ({ value: s.publicId, label: `${s.name} (/store/${s.slug}/)` }));
  return (
    <>
      <AdminHeading
        title={store.name}
        back={{ href: "/admin/stores/", label: "Merchants" }}
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge status={store.status} />
            <span className="text-muted-strong">Updated {adminDate(store.updatedAt)}</span>
            {store.status === "published" ? (
              <Link href={storePath(store.slug)} className={tableLink}>
                View the store page
              </Link>
            ) : null}
          </span>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Linked records">
        {[
          ["Coupons", coupons],
          ["Deals", deals],
          ["Active coupons", store.stats.activeCoupons],
          ["Old addresses redirecting here", redirectsHere],
        ].map(([label, n]) => (
          <div key={label} className="rounded-card border border-border bg-white p-3">
            <dt className="text-xs text-muted-strong">{label}</dt>
            <dd className="text-lg font-semibold text-heading tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      <p className="mb-6 text-sm">
        <Link href={`/admin/coupons/?store=${store.slug}`} className={tableLink}>
          This store&apos;s coupons
        </Link>
        {" · "}
        <Link href={`/admin/deals/?store=${store.slug}`} className={tableLink}>
          This store&apos;s deals
        </Link>
      </p>
      <StoreForm
        key={store.updatedAt.toISOString()}
        initial={{ ...storeValues(store, categories), ...(logos ? { logo_media: logos.current } : {}) }}
        categories={formCategories}
        logos={logos?.options}
      />
      <section aria-labelledby="merge" className="mt-10 rounded-card border border-danger/40 bg-white p-4 sm:p-5">
        <h2 id="merge" className="text-h3">
          Merge a duplicate
        </h2>
        <p className="mt-1 text-sm text-body">
          Use this when <strong>{store.name}</strong> is a duplicate of another store. Its coupons, deals, verification records, click records and affiliate links move to the store that stays, and so do reviews and saved stores, except where that person already has one there. This store is then disabled (not deleted), its name becomes an other name of the store that stays, and{" "}
          <code className="text-xs">{storePath(store.slug)}</code> redirects there. The merge is refused while both stores have live coupons with the same code.
        </p>
        <div className="mt-4">
          {targets.length ? (
            <MergeStoreForm id={store.publicId} updatedAt={store.updatedAt.toISOString()} name={store.name} targets={targets} />
          ) : (
            <p className="text-sm text-muted-strong">There is no other store to merge into.</p>
          )}
        </div>
      </section>
    </>
  );
}
