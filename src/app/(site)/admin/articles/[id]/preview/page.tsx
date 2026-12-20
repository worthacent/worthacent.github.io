import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { contentReady } from "@/lib/auth/readiness";
import { articlePreview } from "@/features/admin/content/values";
import { findArticle } from "@/features/content/repository";
import { CONTENT_STATUS_LABELS } from "@/features/content/limits";
import { AccountLoading } from "@/components/account/account-page";
import { ArticlePage } from "@/components/content/article-views";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Article preview", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;

/** The article as its public page would show it, whatever its status (staff only). */
export default function ArticlePreviewPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Preview params={params} />
    </Suspense>
  );
}

async function Preview({ params }: { params: Params }) {
  await requireAdmin("content.manage");
  const { id } = await params;
  const db = await getDb();
  if (!(await contentReady(db))) notFound();
  const article = await findArticle(db, id);
  if (!article) notFound();
  const view = await articlePreview(db, article);
  return (
    <>
      <Alert tone="info" className="mb-4">
        Preview of a {CONTENT_STATUS_LABELS[article.status].toLowerCase()} article. Draft images and author profiles are shown here only.{" "}
        <Link href={`/admin/articles/${id}/`} className="inline-flex min-h-6 items-center font-medium underline underline-offset-2">
          Back to the editor
        </Link>
      </Alert>
      <div data-testid="article-preview">
        <ArticlePage article={view} />
      </div>
    </>
  );
}
