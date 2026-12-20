import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireAdmin } from "@/lib/auth/viewer";
import { oneParam } from "@/features/admin/catalog/shared";
import { CLICK_WINDOW_DAYS } from "@/features/admin/dashboard";
import { entityHistory } from "@/features/admin/moderation/repository";
import { loadAffiliateLink, splitAffiliateUrl } from "@/features/admin/affiliates/repository";
import { AccountLoading } from "@/components/account/account-page";
import { AffiliateActiveForm, AffiliateLinkForm } from "@/components/admin/affiliate-forms";
import { adminDate, AdminHeading, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { Panel } from "@/components/admin/moderation-ui";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Affiliate link", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function AffiliateLinkPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <AffiliateLink params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const ACTION_TEXT: Record<string, string> = {
  "affiliate.create": "Created",
  "affiliate.update": "Edited",
  "affiliate.activate": "Activated",
  "affiliate.deactivate": "Deactivated",
};

async function AffiliateLink({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin("affiliate.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const db = await getDb();
  const detail = await loadAffiliateLink(db, id);
  if (!detail) notFound();
  const { doc, store } = detail;
  const history = await entityHistory(db, "affiliate_links", id);
  const split = splitAffiliateUrl(doc.url);
  const fallback = detail.scope === "store" ? `the merchant's website${store.websiteUrl ? ` (${store.websiteUrl})` : ""}` : "the offer's own link, then the store's link or website";
  return (
    <>
      <AdminHeading
        title={doc.network}
        back={{ href: "/admin/affiliate-links/", label: "Affiliate links" }}
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            {doc.active ? <Badge tone={detail.inUse ? "verified" : "info"}>{detail.inUse ? "Active, in use" : "Active"}</Badge> : <Badge>Inactive</Badge>}
            <span className="text-muted-strong">
              {store.name} · {detail.scopeLabel}
            </span>
            <Link href={`/admin/stores/${store.publicId}/`} className={tableLink}>
              Open the store
            </Link>
          </span>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <AffiliateLinkForm
          key={doc.updatedAt.toISOString()}
          initial={{
            id,
            updated_at: doc.updatedAt.toISOString(),
            network: doc.network,
            base_url: split.base,
            params: split.params,
            campaign: doc.campaign ?? "",
            notes: doc.notes ?? "",
            active: doc.active ? "true" : "",
          }}
          stores={[]}
          merchantNote={`The link must be on ${store.domain ?? "the merchant's website"} or on an approved affiliate network host.`}
        />
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Status" testId="affiliate-status">
            <p className="mb-3 text-muted-strong">
              {doc.active ? `Outbound clicks in this scope use this link. When it is deactivated they go to ${fallback}.` : `Inactive: outbound clicks go to ${fallback}.`}
            </p>
            <AffiliateActiveForm id={id} updatedAt={doc.updatedAt.toISOString()} active={doc.active} />
          </Panel>
          <Panel title="Clicks" testId="affiliate-clicks">
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
              <dt className="text-muted-strong">Last 30 days</dt>
              <dd className="tabular-nums">{detail.clicks.last30}</dd>
              <dt className="text-muted-strong">Last {CLICK_WINDOW_DAYS} days</dt>
              <dd className="tabular-nums">{detail.clicks.retained}</dd>
            </dl>
            <p className="mt-2 text-muted-strong">Real outbound clicks through this link. Older clicks are deleted after {CLICK_WINDOW_DAYS} days. Revenue and conversions are not tracked.</p>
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
        </div>
      </div>
    </>
  );
}
