import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { requireAdmin } from "@/lib/auth/viewer";
import { loadCategoryOptions } from "@/features/admin/catalog/categories";
import { audienceOptions, categoryOptionsForForm, labelOptions, occasionOptions, storeOptionsForForm } from "@/features/admin/catalog/form-options";
import { findDealByPublicId } from "@/features/admin/catalog/offers";
import { oneParam } from "@/features/admin/catalog/shared";
import { dealValues } from "@/features/admin/catalog/values";
import { dealPath } from "@/features/deal-pages/seo";
import { AccountLoading } from "@/components/account/account-page";
import { DealForm } from "@/components/admin/catalog-forms";
import { mediaPickerData } from "@/features/media/picker";
import { adminDate, AdminHeading, SavedNotice, StatusBadge, tableLink } from "@/components/admin/catalog-ui";

export const metadata: Metadata = { title: "Edit deal", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function EditDealPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <EditDeal params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditDeal({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin("catalog.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const db = await getDb();
  const deal = await findDealByPublicId(db, id);
  if (!deal) notFound();
  const [store, stores, categories, formCategories, images] = await Promise.all([
    col(db, "stores").findOne({ _id: deal.storeId }, { projection: { slug: 1, name: 1, status: 1 } }),
    storeOptionsForForm(db),
    loadCategoryOptions(db),
    categoryOptionsForForm(db),
    mediaPickerData(db, "deal_image", deal.images.find((i) => i.mediaId)?.mediaId),
  ]);
  const media = deal.images.filter((i) => i.mediaId).length;
  return (
    <>
      <AdminHeading
        title={deal.title}
        back={{ href: "/admin/deals/", label: "Deals" }}
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge status={deal.status} />
            <span className="text-muted-strong">
              {store?.name ?? "Unknown store"} · updated {adminDate(deal.updatedAt)}
              {deal.discountPercent !== undefined ? ` · ${deal.discountPercent}% off (calculated)` : ""}
            </span>
            {deal.status === "published" && store?.status === "published" ? (
              <Link href={dealPath(deal.slug)} className={tableLink}>
                View the deal page
              </Link>
            ) : null}
          </span>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <DealForm
        key={deal.updatedAt.toISOString()}
        initial={{ ...dealValues(deal, store?.slug ?? "", categories), ...(images ? { image_media: images.current } : {}) }}
        images={images?.options}
        options={{ stores, categories: formCategories, labels: labelOptions(deal.labels), occasions: occasionOptions(), audiences: audienceOptions() }}
        imagePreview={
          deal.images.length ? (
            <p className="text-sm text-muted-strong">
              {deal.images.length} {deal.images.length === 1 ? "image" : "images"} stored{media ? ` (${media} from the media library)` : ""}. A new image URL or library image replaces them.
            </p>
          ) : (
            <p className="text-sm text-muted-strong">No image yet. Deals without an image are not shown in Today&apos;s hottest picks.</p>
          )
        }
      />
    </>
  );
}
