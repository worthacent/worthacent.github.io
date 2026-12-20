import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { mediaLibraryReady } from "@/lib/auth/readiness";
import { oneParam, parsePage } from "@/features/admin/catalog/shared";
import { MEDIA_KINDS, MEDIA_KIND_SPECS, MEDIA_STATUSES, MEDIA_STATUS_LABELS, adminMediaPath, formatBytes } from "@/features/media/limits";
import { listMedia, MEDIA_PAGE_SIZE } from "@/features/media/repository";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading, FilterBar, ListPagination, ResultCount, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Media library", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Media library (Phase 8D, D-080): editors, administrators and super administrators. */
export default function AdminMediaPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Library searchParams={searchParams} />
    </Suspense>
  );
}

const KIND_FILTER = MEDIA_KINDS.map((k) => ({ value: k, label: MEDIA_KIND_SPECS[k].label }));
const STATUS_FILTER = MEDIA_STATUSES.map((s) => ({ value: s, label: MEDIA_STATUS_LABELS[s] }));
const STATUS_TONE = { draft: "info", published: "verified", archived: "neutral" } as const;

async function Library({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("content.manage");
  const sp = await searchParams;
  const db = await getDb();
  const ready = await mediaLibraryReady(db);
  const heading = (
    <AdminHeading
      title="Media library"
      description="Images for merchant logos, deals, articles, authors and other parts of the site. Each image is re-encoded on upload and appears on the site only when it is published and chosen in a form; until then pages keep their placeholder."
      action={
        ready ? (
          <ButtonLink href="/admin/media/new/" variant="primary">
            Upload an image
          </ButtonLink>
        ) : undefined
      }
    />
  );
  if (!ready) {
    return (
      <>
        {heading}
        <Alert tone="info">The media library is not available yet: its database change has not been applied.</Alert>
      </>
    );
  }
  const params = { q: oneParam(sp.q, 100), kind: oneParam(sp.kind, 20), status: oneParam(sp.status, 20) };
  const kind = (MEDIA_KINDS as readonly string[]).includes(params.kind) ? params.kind : "";
  const status = (MEDIA_STATUSES as readonly string[]).includes(params.status) ? params.status : "";
  const page = parsePage(sp.page);
  const list = await listMedia(db, { q: params.q, kind, status, page });
  const pages = Math.max(1, Math.ceil(list.total / MEDIA_PAGE_SIZE));
  return (
    <>
      {heading}
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <FilterBar
        label="Filter images"
        clearHref="/admin/media/"
        search={{ name: "q", label: "Search", value: params.q, placeholder: "Name, alt text, credit or file name" }}
        selects={[
          { name: "kind", label: "Purpose", value: kind, options: KIND_FILTER },
          { name: "status", label: "Status", value: status, options: STATUS_FILTER },
        ]}
      />
      <ResultCount total={list.total} noun={["image", "images"]} />
      {list.rows.length === 0 ? (
        <EmptyState className="rounded-card border border-border bg-white" title="No images" description={params.q || kind || status ? "Change the search or filters." : "Upload the first image. Only images WorthACent has the right to use."} />
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="Images, newest first" data-testid="media-grid">
          {list.rows.map((m) => (
            <li key={m.publicId} className="flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-white">
              <div className="flex aspect-[4/3] items-center justify-center bg-bg-alt p-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- staff-only preview, already a small WebP */}
                <img src={adminMediaPath(m.publicId, "thumb")} alt="" width={m.thumb.width} height={m.thumb.height} loading="lazy" className="max-h-full max-w-full object-contain" />
              </div>
              <div className="flex flex-col gap-1 p-3 text-sm">
                <Link href={`/admin/media/${m.publicId}/`} className={`${tableLink} break-words`}>
                  {m.title}
                </Link>
                <span className="text-muted-strong">{MEDIA_KIND_SPECS[m.kind].label}</span>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone={STATUS_TONE[m.status as keyof typeof STATUS_TONE] ?? "neutral"}>{MEDIA_STATUS_LABELS[m.status as keyof typeof MEDIA_STATUS_LABELS] ?? m.status}</Badge>
                  <span className="text-xs text-muted-strong tabular-nums">
                    {m.file.width} × {m.file.height} · {formatBytes(m.file.bytes)}
                  </span>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ListPagination page={page} pages={pages} base="/admin/media/" params={{ q: params.q, kind, status }} />
    </>
  );
}
