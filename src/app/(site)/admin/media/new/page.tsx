import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { mediaLibraryReady } from "@/lib/auth/readiness";
import { MEDIA_KINDS } from "@/features/media/limits";
import { oneParam } from "@/features/admin/catalog/shared";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading } from "@/components/admin/catalog-ui";
import { MediaUploadForm } from "@/components/admin/media-forms";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Upload an image", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function NewMediaPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <NewMedia searchParams={searchParams} />
    </Suspense>
  );
}

async function NewMedia({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("content.manage");
  const sp = await searchParams;
  const ready = await mediaLibraryReady(await getDb());
  const kind = oneParam(sp.kind, 20);
  return (
    <>
      <AdminHeading title="Upload an image" back={{ href: "/admin/media/", label: "Media library" }} />
      {ready ? (
        <div className="max-w-3xl">
          <MediaUploadForm initial={{ kind: (MEDIA_KINDS as readonly string[]).includes(kind) ? kind : "logo" }} />
        </div>
      ) : (
        <Alert tone="info">The media library is not available yet: its database change has not been applied.</Alert>
      )}
    </>
  );
}
