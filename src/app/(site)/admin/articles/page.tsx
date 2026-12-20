import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { requireAdmin } from "@/lib/auth/viewer";
import { contentReady } from "@/lib/auth/readiness";
import { oneParam, parsePage } from "@/features/admin/catalog/shared";
import { ARTICLE_KIND_LABELS, ARTICLE_KINDS, CONTENT_STATUS_LABELS, CONTENT_STATUSES } from "@/features/content/limits";
import { listArticles } from "@/features/content/repository";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, cell, DataTable, FilterBar, ListPagination, ResultCount, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { ContentNotReady, ContentStatusBadge } from "@/components/admin/content-ui";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Articles", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function AdminArticlesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Articles searchParams={searchParams} />
    </Suspense>
  );
}

async function Articles({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("content.manage");
  const sp = await searchParams;
  const db = await getDb();
  const heading = (
    <AdminHeading
      title="Articles"
      description="Shopping guides, savings tips and research. Every published article needs a published author profile and a summary."
      action={
        <ButtonLink href="/admin/articles/new/" variant="primary">
          Write an article
        </ButtonLink>
      }
    />
  );
  if (!(await contentReady(db))) {
    return (
      <>
        <AdminHeading title="Articles" />
        <ContentNotReady what="Articles" />
      </>
    );
  }
  const q = oneParam(sp.q, 64);
  const status = oneParam(sp.status, 20);
  const kind = oneParam(sp.kind, 20);
  const author = oneParam(sp.author, 24);
  const [list, authors] = await Promise.all([
    listArticles(db, { q, status, kind, author, page: parsePage(sp.page) }),
    col(db, "authors").find({}, { projection: { name: 1 } }).sort({ name: 1 }).limit(500).toArray(),
  ]);
  const names = new Map(authors.map((a) => [a._id.toHexString(), a.name]));
  return (
    <>
      {heading}
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <FilterBar
        label="Filter articles"
        clearHref="/admin/articles/"
        search={{ name: "q", label: "Title or slug", value: q }}
        selects={[
          { name: "status", label: "Status", value: status, options: CONTENT_STATUSES.map((s) => ({ value: s, label: CONTENT_STATUS_LABELS[s] })) },
          { name: "kind", label: "Type", value: kind, options: ARTICLE_KINDS.map((k) => ({ value: k, label: ARTICLE_KIND_LABELS[k] })) },
          { name: "author", label: "Author", value: author, options: authors.map((a) => ({ value: a._id.toHexString(), label: a.name })) },
        ]}
      />
      <ResultCount total={list.total} noun={["article", "articles"]} />
      {list.rows.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No articles" description={q || status || kind || author ? "No article matches these filters." : "Write the first article. It stays a draft until you publish it."} />
      ) : (
        <DataTable caption="Articles, most recently changed first" head={["Article", "Type", "Status", "Authors", "Updated"]}>
          {list.rows.map((a) => (
            <tr key={a._id.toHexString()} data-testid={`article-row-${a.slug}`}>
              <td className={cell}>
                <Link href={`/admin/articles/${a._id.toHexString()}/`} className={tableLink}>
                  {a.title}
                </Link>
                <span className="block text-xs text-muted-strong">/blog/{a.slug}/{a.featured ? " · Featured" : ""}</span>
              </td>
              <td className={cell}>{ARTICLE_KIND_LABELS[a.kind]}</td>
              <td className={cell}>
                <ContentStatusBadge status={a.status} />
              </td>
              <td className={cell}>{a.authorIds.map((i) => names.get(i.toHexString()) ?? "Unknown").join(", ") || "None yet"}</td>
              <td className={cell}>{adminDate(a.updatedAt)}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <ListPagination page={list.page} pages={list.pages} base="/admin/articles/" params={{ q, status, kind, author }} />
    </>
  );
}
