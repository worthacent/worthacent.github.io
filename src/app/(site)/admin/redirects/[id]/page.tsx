import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { oneParam } from "@/features/admin/catalog/shared";
import { findRedirect } from "@/features/redirects/repository";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, SavedNotice } from "@/components/admin/catalog-ui";
import { RedirectForm } from "@/components/admin/seo-forms";

export const metadata: Metadata = { title: "Edit redirect", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function EditRedirectPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <EditRedirect params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditRedirect({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin("seo.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const r = await findRedirect(await getDb(), id);
  if (!r) notFound();
  return (
    <>
      <AdminHeading title="Edit redirect" back={{ href: "/admin/redirects/", label: "Redirects" }} description={<span className="text-sm text-muted-strong">Created {adminDate(r.createdAt)} · Updated {adminDate(r.updatedAt)}</span>} />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <RedirectForm key={r.updatedAt.toISOString()} initial={{ id, updated_at: r.updatedAt.toISOString(), from_path: r.fromPath, to_path: r.toPath, status_code: String(r.statusCode), active: r.active ? "true" : "" }} />
    </>
  );
}
