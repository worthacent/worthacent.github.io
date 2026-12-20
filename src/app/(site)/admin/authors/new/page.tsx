import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { contentReady } from "@/lib/auth/readiness";
import { mediaPickerData } from "@/features/media/picker";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading } from "@/components/admin/catalog-ui";
import { AuthorForm } from "@/components/admin/content-forms";
import { ContentNotReady } from "@/components/admin/content-ui";

export const metadata: Metadata = { title: "Add an author", robots: { index: false, follow: false } };

export default function NewAuthorPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <NewAuthor />
    </Suspense>
  );
}

async function NewAuthor() {
  await requireAdmin("content.manage");
  const db = await getDb();
  const back = { href: "/admin/authors/", label: "Authors" };
  if (!(await contentReady(db))) {
    return (
      <>
        <AdminHeading title="Add an author" back={back} />
        <ContentNotReady what="Author profiles" />
      </>
    );
  }
  const photos = await mediaPickerData(db, "author_image");
  return (
    <>
      <AdminHeading title="Add an author" back={back} />
      <AuthorForm initial={{ status: "draft", photo_media: "" }} photos={photos?.options} />
    </>
  );
}
