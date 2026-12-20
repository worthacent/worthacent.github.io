import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { contentReady } from "@/lib/auth/readiness";
import { SEO_PAGE_KEYS, SEO_PAGES } from "@/features/content/limits";
import { listSeoMetadata } from "@/features/seo/repository";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, cell, DataTable, tableLink } from "@/components/admin/catalog-ui";
import { ContentNotReady } from "@/components/admin/content-ui";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "SEO", robots: { index: false, follow: false } };

export default function AdminSeoPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <SeoPages />
    </Suspense>
  );
}

async function SeoPages() {
  await requireAdmin("seo.manage");
  const db = await getDb();
  if (!(await contentReady(db))) {
    return (
      <>
        <AdminHeading title="SEO" />
        <ContentNotReady what="SEO settings" />
      </>
    );
  }
  const docs = await listSeoMetadata(db);
  return (
    <>
      <AdminHeading title="SEO" description="Search titles, descriptions, canonical paths, sharing images, indexing and sitemap inclusion of the site's main pages. Stores, categories, deals and articles keep their own SEO fields in their editors." />
      <Alert tone="info" className="mb-6">
        Before launch the whole site asks search engines not to index it, and canonical URLs are not published. These settings are stored now and take effect at launch.{" "}
        <Link href="/admin/redirects/" className="inline-flex min-h-6 items-center font-medium underline underline-offset-2">
          Manage redirects
        </Link>
      </Alert>
      <DataTable caption="Pages with SEO settings" head={["Page", "Title", "Indexing", "Sitemap", "Updated"]} minWidth="40rem">
        {SEO_PAGE_KEYS.map((key) => {
          const d = docs.get(key);
          return (
            <tr key={key} data-testid={`seo-row-${key}`}>
              <td className={cell}>
                <Link href={`/admin/seo/${key}/`} className={tableLink}>
                  {SEO_PAGES[key].label}
                </Link>
                <span className="block text-xs text-muted-strong">{SEO_PAGES[key].path}</span>
              </td>
              <td className={cell}>{d?.title ?? <span className="text-muted-strong">Generated</span>}</td>
              <td className={cell}>{d?.noindex ? "Not indexed" : "Indexed at launch"}</td>
              <td className={cell}>{d ? (d.sitemap ? "Included" : "Left out") : "Included"}</td>
              <td className={cell}>{d ? adminDate(d.updatedAt) : "Not set"}</td>
            </tr>
          );
        })}
      </DataTable>
    </>
  );
}
