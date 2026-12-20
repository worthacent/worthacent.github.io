import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { contentReady } from "@/lib/auth/readiness";
import { oneParam } from "@/features/admin/catalog/shared";
import { articleValues, authorOptions } from "@/features/admin/content/values";
import { articlePath, findArticle } from "@/features/content/repository";
import { findPublicArticle } from "@/features/content/public";
import { mediaPickerData } from "@/features/media/picker";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { Section } from "@/components/admin/catalog-forms";
import { ArticleForm, DeleteDraftForm } from "@/components/admin/content-forms";
import { ContentStatusBadge } from "@/components/admin/content-ui";

export const metadata: Metadata = { title: "Edit article", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function EditArticlePage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <EditArticle params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditArticle({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin("content.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const db = await getDb();
  if (!(await contentReady(db))) notFound();
  const article = await findArticle(db, id);
  if (!article) notFound();
  const [authors, images] = await Promise.all([authorOptions(db, article.authorIds.map((i) => i.toHexString())), mediaPickerData(db, "article_image", article.featuredMediaId)]);
  // Public only when published and every author is published (D-047).
  const isPublic = article.status === "published" && (await findPublicArticle(db, article.slug)) !== null;
  return (
    <>
      <AdminHeading
        title={article.title}
        back={{ href: "/admin/articles/", label: "Articles" }}
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <ContentStatusBadge status={article.status} />
            <span className="text-muted-strong">
              {article.publishedAt ? `First published ${adminDate(article.publishedAt)} · ` : ""}Updated {adminDate(article.updatedAt)}
            </span>
            <Link href={`/admin/articles/${id}/preview/`} className={tableLink}>
              Preview
            </Link>
            {isPublic ? (
              <Link href={articlePath(article.slug)} className={tableLink}>
                View the article
              </Link>
            ) : null}
          </span>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <ArticleForm key={article.updatedAt.toISOString()} initial={articleValues(article, images?.current ?? "")} authors={authors} images={images?.options} />
      {article.status === "draft" && !article.publishedAt ? (
        <div className="mt-8">
          <Section title="Delete this draft" description="It was never published, so it can be deleted. Published articles are archived instead, so their history stays.">
            <DeleteDraftForm kind="article" id={id} updatedAt={article.updatedAt.toISOString()} />
          </Section>
        </div>
      ) : null}
    </>
  );
}
