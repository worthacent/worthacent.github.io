import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { contentReady } from "@/lib/auth/readiness";
import { authorOptions } from "@/features/admin/content/values";
import { mediaPickerData } from "@/features/media/picker";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading } from "@/components/admin/catalog-ui";
import { ArticleForm } from "@/components/admin/content-forms";
import { ContentNotReady } from "@/components/admin/content-ui";

export const metadata: Metadata = { title: "Write an article", robots: { index: false, follow: false } };

export default function NewArticlePage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <NewArticle />
    </Suspense>
  );
}

async function NewArticle() {
  await requireAdmin("content.manage");
  const db = await getDb();
  const back = { href: "/admin/articles/", label: "Articles" };
  if (!(await contentReady(db))) {
    return (
      <>
        <AdminHeading title="Write an article" back={back} />
        <ContentNotReady what="Articles" />
      </>
    );
  }
  const [authors, images] = await Promise.all([authorOptions(db), mediaPickerData(db, "article_image")]);
  return (
    <>
      <AdminHeading title="Write an article" back={back} />
      <ArticleForm initial={{ kind: "guide", status: "draft", featured_media: "" }} authors={authors} images={images?.options} />
    </>
  );
}
