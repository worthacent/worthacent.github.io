import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { mediaLibraryReady } from "@/lib/auth/readiness";
import { oneParam } from "@/features/admin/catalog/shared";
import { entityHistory } from "@/features/admin/moderation/repository";
import { MEDIA_KIND_SPECS, MEDIA_RIGHTS_LABELS, MEDIA_STATUS_LABELS, adminMediaPath, formatBytes, publicMediaPath } from "@/features/media/limits";
import { findMediaByPublicId, mediaUsage } from "@/features/media/repository";
import { col } from "@/lib/db/collections";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { MediaDeleteForm, MediaDetailsForm, MediaStatusForm } from "@/components/admin/media-forms";
import { Panel } from "@/components/admin/moderation-ui";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Image", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function MediaItemPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <MediaItem params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const ACTION_TEXT: Record<string, string> = {
  "media.upload": "Uploaded",
  "media.update": "Edited",
  "media.publish": "Published",
  "media.unpublish": "Returned to draft",
  "media.archive": "Archived",
  "media.restore": "Restored",
};
const STATUS_TONE = { draft: "info", published: "verified", archived: "neutral" } as const;

async function MediaItem({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin("content.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const db = await getDb();
  if (!(await mediaLibraryReady(db))) notFound();
  const doc = await findMediaByPublicId(db, id);
  if (!doc) notFound();
  const [uses, history, uploader] = await Promise.all([
    mediaUsage(db, doc._id),
    entityHistory(db, "media", doc.publicId),
    col(db, "users").findOne({ _id: doc.uploadedBy }, { projection: { name: 1 } }),
  ]);
  const status = doc.status as keyof typeof STATUS_TONE;
  const updatedAt = doc.updatedAt.toISOString();
  return (
    <>
      <AdminHeading
        title={doc.title}
        back={{ href: "/admin/media/", label: "Media library" }}
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={STATUS_TONE[status] ?? "neutral"}>{MEDIA_STATUS_LABELS[status] ?? doc.status}</Badge>
            <span className="text-muted-strong">
              {MEDIA_KIND_SPECS[doc.kind].label} · {doc.publicId}
            </span>
          </span>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Preview" testId="media-preview-panel">
            <div className="flex items-center justify-center rounded-control border border-border bg-bg-alt p-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- staff-only preview of the stored WebP */}
              <img src={adminMediaPath(doc.publicId)} alt={doc.alt} width={doc.file.width} height={doc.file.height} className="h-auto max-h-96 w-auto max-w-full object-contain" />
            </div>
            <p className="mt-2 text-muted-strong">
              {doc.status === "published" ? (
                <>
                  Public address:{" "}
                  <a href={publicMediaPath(doc.publicId)} className={`${tableLink} break-all`}>
                    {publicMediaPath(doc.publicId)}
                  </a>
                </>
              ) : (
                "Not public: only signed-in staff can see this image until it is published."
              )}
            </p>
          </Panel>
          <MediaDetailsForm
            key={updatedAt}
            initial={{
              id: doc.publicId,
              updated_at: updatedAt,
              title: doc.title,
              alt: doc.alt,
              attribution: doc.attribution ?? "",
              rights_basis: doc.rights.basis,
              rights_note: doc.rights.note ?? "",
            }}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Status" testId="media-status">
            <p className="mb-3 text-muted-strong">
              {doc.status === "published"
                ? "Shown on the site wherever a record uses it."
                : doc.status === "draft"
                  ? "Can be chosen in forms, but the site keeps its placeholder until the image is published."
                  : "Archived: it cannot be chosen in forms and is not shown on the site."}
            </p>
            <MediaStatusForm key={updatedAt} id={doc.publicId} updatedAt={updatedAt} status={doc.status} />
          </Panel>
          <Panel title="Used by" testId="media-usage">
            {uses.length ? (
              <ul className="flex flex-col gap-1">
                {uses.map((u) => (
                  <li key={`${u.where}-${u.label}-${u.href ?? ""}`}>
                    {u.href ? (
                      <Link href={u.href} className={tableLink}>
                        {u.label}
                      </Link>
                    ) : (
                      u.label
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-strong">Not used by any record.</p>
            )}
          </Panel>
          <Panel title="File" testId="media-file">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt className="text-muted-strong">Stored</dt>
              <dd className="tabular-nums">
                WebP, {doc.file.width} × {doc.file.height}, {formatBytes(doc.file.bytes)}
              </dd>
              <dt className="text-muted-strong">Thumbnail</dt>
              <dd className="tabular-nums">
                {doc.thumb.width} × {doc.thumb.height}, {formatBytes(doc.thumb.bytes)}
              </dd>
              <dt className="text-muted-strong">Uploaded file</dt>
              <dd className="break-all">
                {doc.original.name} ({doc.original.type.replace("image/", "").toUpperCase()}, {doc.original.width} × {doc.original.height}, {formatBytes(doc.original.bytes)})
              </dd>
              <dt className="text-muted-strong">Uploaded</dt>
              <dd>
                {adminDate(doc.createdAt)} by {uploader?.name ?? "a deleted account"}
              </dd>
              <dt className="text-muted-strong">Rights</dt>
              <dd>{MEDIA_RIGHTS_LABELS[doc.rights.basis]}</dd>
            </dl>
          </Panel>
          <Panel title="History" testId="history">
            <ol className="flex flex-col gap-3">
              {history.map((h) => (
                <li key={h.id} className="border-l-2 border-border pl-3">
                  <p className="font-medium text-heading">
                    {ACTION_TEXT[h.action] ?? h.action} by {h.actorName}
                  </p>
                  <p className="text-muted-strong">{adminDate(h.at)}</p>
                </li>
              ))}
              {history.length === 0 ? <li className="text-muted-strong">No recorded changes.</li> : null}
            </ol>
          </Panel>
          <Panel title="Delete" testId="media-delete">
            {uses.length ? (
              <p className="text-muted-strong">An image that is in use cannot be deleted. Remove it from the records above first.</p>
            ) : (
              <>
                <p className="mb-3 text-muted-strong">Removes the image and its files for good. Needs your password.</p>
                <MediaDeleteForm id={doc.publicId} updatedAt={updatedAt} />
              </>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
