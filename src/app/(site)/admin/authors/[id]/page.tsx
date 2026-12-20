import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { requireAdmin } from "@/lib/auth/viewer";
import { contentReady } from "@/lib/auth/readiness";
import { oneParam } from "@/features/admin/catalog/shared";
import { authorValues } from "@/features/admin/content/values";
import { authorPath, findAuthor } from "@/features/content/repository";
import { findPublicAuthor } from "@/features/content/public";
import { mediaPickerData } from "@/features/media/picker";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { Section } from "@/components/admin/catalog-forms";
import { AuthorForm, DeleteDraftForm } from "@/components/admin/content-forms";
import { ContentStatusBadge } from "@/components/admin/content-ui";

export const metadata: Metadata = { title: "Edit author", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function EditAuthorPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <EditAuthor params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditAuthor({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin("content.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const db = await getDb();
  if (!(await contentReady(db))) notFound();
  const author = await findAuthor(db, id);
  if (!author) notFound();
  const [photos, articles, recorder, isPublic] = await Promise.all([
    mediaPickerData(db, "author_image", author.photoMediaId),
    col(db, "articles").countDocuments({ authorIds: author._id }),
    author.consent ? col(db, "users").findOne({ _id: author.consent.confirmedBy }, { projection: { name: 1 } }) : null,
    author.status === "published" ? findPublicAuthor(db, author.slug).then(Boolean) : false,
  ]);
  const consent = author.consent ? { by: recorder?.name || "a staff member", at: adminDate(author.consent.confirmedAt), note: author.consent.note } : undefined;
  return (
    <>
      <AdminHeading
        title={author.name}
        back={{ href: "/admin/authors/", label: "Authors" }}
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <ContentStatusBadge status={author.status} />
            <span className="text-muted-strong">
              {articles} {articles === 1 ? "article" : "articles"} · Updated {adminDate(author.updatedAt)}
            </span>
            {isPublic ? (
              <Link href={authorPath(author.slug)} className={tableLink}>
                View the profile
              </Link>
            ) : null}
          </span>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <AuthorForm key={author.updatedAt.toISOString()} initial={authorValues(author, photos?.current ?? "")} photos={photos?.options} consent={consent} />
      {author.status === "draft" && articles === 0 ? (
        <div className="mt-8">
          <Section title="Delete this draft" description="A draft profile without articles can be deleted.">
            <DeleteDraftForm kind="author" id={id} updatedAt={author.updatedAt.toISOString()} />
          </Section>
        </div>
      ) : null}
    </>
  );
}
