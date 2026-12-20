import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { requireAdmin } from "@/lib/auth/viewer";
import { contentReady } from "@/lib/auth/readiness";
import { oneParam, parsePage } from "@/features/admin/catalog/shared";
import { CONTENT_STATUS_LABELS, CONTENT_STATUSES } from "@/features/content/limits";
import { listAuthors } from "@/features/content/repository";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading, cell, DataTable, FilterBar, ListPagination, ResultCount, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { ContentNotReady, ContentStatusBadge } from "@/components/admin/content-ui";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Authors", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function AdminAuthorsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Authors searchParams={searchParams} />
    </Suspense>
  );
}

async function Authors({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("content.manage");
  const sp = await searchParams;
  const db = await getDb();
  if (!(await contentReady(db))) {
    return (
      <>
        <AdminHeading title="Authors" />
        <ContentNotReady what="Author profiles" />
      </>
    );
  }
  const q = oneParam(sp.q, 64);
  const status = oneParam(sp.status, 20);
  const list = await listAuthors(db, { q, status, page: parsePage(sp.page) });
  const counts = new Map(
    (await col(db, "articles").aggregate<{ _id: unknown; n: number }>([{ $match: { authorIds: { $in: list.rows.map((r) => r._id) } } }, { $unwind: "$authorIds" }, { $group: { _id: "$authorIds", n: { $sum: 1 } } }]).toArray()).map((r) => [String(r._id), r.n]),
  );
  return (
    <>
      <AdminHeading
        title="Authors"
        description="Profiles of the real people who write or review articles. A profile is published only with their recorded consent."
        action={
          <ButtonLink href="/admin/authors/new/" variant="primary">
            Add an author
          </ButtonLink>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <FilterBar
        label="Filter authors"
        clearHref="/admin/authors/"
        search={{ name: "q", label: "Name or slug", value: q }}
        selects={[{ name: "status", label: "Status", value: status, options: CONTENT_STATUSES.map((s) => ({ value: s, label: CONTENT_STATUS_LABELS[s] })) }]}
      />
      <ResultCount total={list.total} noun={["author", "authors"]} />
      {list.rows.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No authors" description={q || status ? "No author matches these filters." : "Add a profile for a real person who agreed to one."} />
      ) : (
        <DataTable caption="Author profiles by name" head={["Author", "Status", "Consent", "Articles"]} minWidth="36rem">
          {list.rows.map((a) => (
            <tr key={a._id.toHexString()} data-testid={`author-row-${a.slug}`}>
              <td className={cell}>
                <Link href={`/admin/authors/${a._id.toHexString()}/`} className={tableLink}>
                  {a.name}
                </Link>
                {a.jobTitle ? <span className="block text-xs text-muted-strong">{a.jobTitle}</span> : null}
              </td>
              <td className={cell}>
                <ContentStatusBadge status={a.status} />
              </td>
              <td className={cell}>{a.consent ? "Recorded" : "Not recorded"}</td>
              <td className={`${cell} tabular-nums`}>{counts.get(a._id.toHexString()) ?? 0}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <ListPagination page={list.page} pages={list.pages} base="/admin/authors/" params={{ q, status }} />
    </>
  );
}
