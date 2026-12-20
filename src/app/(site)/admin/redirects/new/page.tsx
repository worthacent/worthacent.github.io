import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/viewer";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading } from "@/components/admin/catalog-ui";
import { RedirectForm } from "@/components/admin/seo-forms";

export const metadata: Metadata = { title: "Add a redirect", robots: { index: false, follow: false } };

export default function NewRedirectPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <NewRedirect />
    </Suspense>
  );
}

async function NewRedirect() {
  await requireAdmin("seo.manage");
  return (
    <>
      <AdminHeading title="Add a redirect" back={{ href: "/admin/redirects/", label: "Redirects" }} />
      <RedirectForm initial={{ status_code: "301", active: "true" }} />
    </>
  );
}
