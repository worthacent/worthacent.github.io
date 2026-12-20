import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { contentReady } from "@/lib/auth/readiness";
import { oneParam } from "@/features/admin/catalog/shared";
import { SEO_PAGES } from "@/features/content/limits";
import { mediaPickerData } from "@/features/media/picker";
import { generatedSeo } from "@/features/seo/generated";
import { findSeoMetadata, isSeoPageKey } from "@/features/seo/repository";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, SavedNotice } from "@/components/admin/catalog-ui";
import { SeoForm } from "@/components/admin/seo-forms";

export const metadata: Metadata = { title: "Page SEO", robots: { index: false, follow: false } };

type Params = Promise<{ key: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function SeoPageEditor({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Editor params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Editor({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin("seo.manage");
  const [{ key }, sp] = await Promise.all([params, searchParams]);
  if (!isSeoPageKey(key)) notFound();
  const db = await getDb();
  if (!(await contentReady(db))) notFound();
  const doc = await findSeoMetadata(db, key);
  const images = await mediaPickerData(db, "social", doc?.socialImageMediaId);
  const page = SEO_PAGES[key];
  return (
    <>
      <AdminHeading title={`SEO: ${page.label}`} back={{ href: "/admin/seo/", label: "SEO" }} description={<span className="text-sm text-muted-strong">{page.path} · {doc ? `Updated ${adminDate(doc.updatedAt)}` : "No settings yet: the page uses its generated values."}</span>} />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <SeoForm
        key={doc?.updatedAt.toISOString() ?? "new"}
        path={page.path}
        generated={generatedSeo(key)}
        images={images?.options}
        initial={{
          key,
          updated_at: doc?.updatedAt.toISOString() ?? "",
          title: doc?.title ?? "",
          description: doc?.description ?? "",
          canonical_path: doc?.canonicalPath ?? "",
          noindex: doc?.noindex ? "true" : "",
          sitemap: doc ? (doc.sitemap ? "true" : "") : "true",
          social_media: images?.current ?? "",
        }}
      />
    </>
  );
}
