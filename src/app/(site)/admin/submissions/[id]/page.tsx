import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { can } from "@/lib/auth/permissions";
import { requireAdmin } from "@/lib/auth/viewer";
import { oneParam } from "@/features/admin/catalog/shared";
import { loadSubmissionDetail } from "@/features/admin/moderation/repository";
import { SUGGESTED_DEAL_LABELS } from "@/features/submissions/schemas";
import { AccountLoading } from "@/components/account/account-page";
import { AdminHeading, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { SubmissionDecisionForm } from "@/components/admin/moderation-forms";
import { ContributorPanel, DecisionBadge, HistoryList, Panel, Signals } from "@/components/admin/moderation-ui";
import type { Values } from "@/components/admin/catalog-forms";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Submission", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function SubmissionPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Submission params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const FIELD_LABELS: Record<string, string> = {
  title: "Title", code: "Code", discountType: "Discount type", offerUrl: "Offer link", expiresAt: "Expires", minSpend: "Minimum order (USD)",
  description: "Description", restrictions: "Restrictions", products: "Applies to", evidence: "Evidence", productName: "Product", link: "Link",
  salePrice: "Sale price (USD)", originalPrice: "Original price (USD)", promoCode: "Promo code", startsAt: "Starts", reasons: "Why it is a good deal",
  introduction: "Introduction", details: "More details", labels: "Labels", customLabels: "Other labels",
};

const cents = (v: unknown) => (typeof v === "number" ? (v / 100).toFixed(2) : "");
const day = (v: unknown) => (typeof v === "string" ? v.slice(0, 10) : "");
const text = (v: unknown) => (typeof v === "string" ? v : "");

/** The stored payload as form values (the public form's field names). */
function formValues(type: "coupon" | "deal", p: Record<string, unknown>): Values {
  if (type === "coupon") {
    return {
      title: text(p.title), code: text(p.code), discountType: text(p.discountType), offerUrl: text(p.offerUrl), expiresAt: day(p.expiresAt),
      minSpend: cents(p.minSpend), description: text(p.description), restrictions: text(p.restrictions), products: text(p.products), evidence: text(p.evidence),
    };
  }
  const labels = Array.isArray(p.labels) ? p.labels.filter((l): l is string => typeof l === "string") : [];
  const suggested = new Set<string>(SUGGESTED_DEAL_LABELS);
  return {
    title: text(p.title), productName: text(p.productName), link: text(p.link), salePrice: cents(p.salePrice), originalPrice: cents(p.originalPrice),
    discountType: text(p.discountType), promoCode: text(p.promoCode), startsAt: day(p.startsAt), expiresAt: day(p.expiresAt), reasons: text(p.reasons),
    introduction: text(p.introduction), details: text(p.details), labels: labels.filter((l) => suggested.has(l)), customLabels: labels.filter((l) => !suggested.has(l)).join(", "),
  };
}

async function Submission({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const viewer = await requireAdmin("moderation.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const detail = await loadSubmissionDetail(await getDb(), id);
  if (!detail) notFound();
  const { doc, store } = detail;
  const type = doc.type === "deal" ? "deal" : "coupon";
  const title = text((doc.payload as { title?: unknown }).title) || (type === "deal" ? "Hot deal" : "Coupon");
  const own = String(doc.submitterId) === viewer.userId;
  const values = formValues(type, doc.payload);
  return (
    <>
      <AdminHeading
        title={title}
        back={{ href: "/admin/submissions/", label: "Submissions" }}
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <DecisionBadge status={doc.status} />
            <span className="text-muted-strong">
              {type === "deal" ? "Hot deal" : "Coupon"} for {store?.name ?? "an unknown store"}
              {store?.domain ? ` (${store.domain})` : ""}
            </span>
            {detail.result ? (
              <Link href={detail.result.href} className={tableLink}>
                Open {detail.result.label}
              </Link>
            ) : null}
          </span>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Signals duplicates={detail.duplicates} signals={detail.signals} warnings={detail.warnings} />
          {doc.status !== "pending" ? (
            <Panel title="Submitted values" testId="submitted-values">
              <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[10rem_minmax(0,1fr)]">
                {Object.entries(values)
                  .filter(([, v]) => (Array.isArray(v) ? v.length : v))
                  .map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="font-medium text-muted-strong">{FIELD_LABELS[k] ?? k}</dt>
                      <dd className="break-words whitespace-pre-line text-heading">{Array.isArray(v) ? v.join(", ") : v}</dd>
                    </div>
                  ))}
              </dl>
              {doc.moderationNotes ? <p className="mt-3">Reason given: {doc.moderationNotes}</p> : null}
            </Panel>
          ) : own ? (
            <Alert tone="info">This is your own submission. Another moderator must decide it.</Alert>
          ) : (
            <>
              <p className="text-sm text-muted-strong">Links are shown as text. Check them in a separate window before approving; do not open unknown links.</p>
              <SubmissionDecisionForm id={id} type={type} initial={values} />
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <ContributorPanel who={detail.submitter} canOpenProfile={can(viewer.role, "users.view")} />
          <Panel title="History" testId="history">
            <HistoryList entries={detail.history} created={{ at: doc.createdAt, by: detail.submitter.name }} />
          </Panel>
        </div>
      </div>
    </>
  );
}
