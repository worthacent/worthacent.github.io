"use client";

import { Award, Star, Tag, Ticket } from "lucide-react";
import type { OfferView, VerificationEvent } from "@/features/store-page/types";
import { activityKind } from "@/features/store-page/labels";
import { ACTIVITY_LABELS, restrictionLine } from "@/features/home/labels";
import { formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { VerificationBadge } from "@/components/ui/verification-badge";
import { GetDealLink, ShowCodeLink } from "./offer-links";
import { SaveButton } from "@/components/community/save-button";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const date = (iso: string) => formatDate(new Date(iso));

export function historyText(e: VerificationEvent): string {
  return ACTIVITY_LABELS[activityKind(e)].text;
}

/** Restrictions, products, eligibility, stacking: only what the record says (§12 popup list, reused on the card). */
export function OfferConditions({ offer }: { offer: Pick<OfferView, "restrictions" | "eligibility" | "products" | "appliesTo" | "stacking" | "description"> }) {
  const rows: [string, string][] = [];
  if (offer.description) rows.push(["About this offer", offer.description]);
  if (offer.restrictions) rows.push(["Restrictions", offer.restrictions]);
  if (offer.products) rows.push(["Applies to", offer.products]);
  else if (offer.appliesTo === "storewide") rows.push(["Applies to", "Sitewide"]);
  if (offer.eligibility) rows.push(["Who can use it", offer.eligibility]);
  if (offer.stacking === "allowed") rows.push(["Combining offers", "Can be combined with other offers"]);
  if (offer.stacking === "not_allowed") rows.push(["Combining offers", "Cannot be combined with other offers"]);
  if (rows.length === 0) return null;
  return (
    <dl className="space-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="font-medium text-heading">{k}</dt>
          <dd className="text-muted-strong">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Store-page coupon card (§11). WorthEPenny-style prominent discount column;
 * every label comes from the record: verification state from trusted records,
 * shopper feedback shown separately (never as verification), a success rate
 * only with enough records, no usage or redemption claims.
 */
export function OfferCard({ offer, storeName, highlight = false }: { offer: OfferView; storeName: string; highlight?: boolean }) {
  const restriction = restrictionLine(offer);
  const expired = offer.state === "expired";
  const votes = offer.votes.worked + offer.votes.failed;
  const hasDetails = !!(offer.description || offer.restrictions || offer.products || offer.eligibility || offer.stacking !== "unknown");
  const action = offer.hasCode ? "Show Code" : "Get Deal";
  const actionLabel = `${action}: ${offer.title}, ${storeName}`;

  return (
    <article
      id={`offer-${offer.offerId}`}
      aria-labelledby={`offer-${offer.offerId}-title`}
      className={cn(
        "scroll-mt-24 rounded-card border bg-white",
        highlight ? "border-brand-700 ring-1 ring-brand-700" : "border-border",
        expired && "bg-bg-alt",
      )}
      data-offer-id={offer.offerId}
    >
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:p-5">
        <div className="flex shrink-0 items-center gap-3 sm:w-28 sm:flex-col sm:items-stretch sm:text-center">
          <p className={cn("text-2xl leading-tight font-extrabold tracking-tight sm:text-[1.65rem]", expired ? "text-muted-strong" : "text-brand-700")}>
            {offer.headline}
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold tracking-wide text-muted-strong uppercase sm:justify-center">
            {offer.hasCode ? <Ticket aria-hidden="true" className="size-3.5" /> : <Tag aria-hidden="true" className="size-3.5" />}
            {offer.hasCode ? "Code" : "Deal"}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <VerificationBadge state={offer.state} />
            {offer.featured ? (
              <Badge tone="featured" icon={<Star aria-hidden="true" className="size-3.5" />}>
                Editor&apos;s pick
              </Badge>
            ) : offer.staffPick ? (
              <Badge tone="featured" icon={<Award aria-hidden="true" className="size-3.5" />}>
                Staff pick
              </Badge>
            ) : null}
            {offer.appliesTo === "storewide" ? <Badge>Sitewide</Badge> : offer.appliesTo === "specific" ? <Badge>Selected items</Badge> : null}
          </div>
          <h3 id={`offer-${offer.offerId}-title`} className="mt-2 text-base leading-snug font-semibold text-heading">
            {offer.title}
          </h3>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-strong">
            {offer.verification.lastSuccessAt && !expired ? <li>Last verified {date(offer.verification.lastSuccessAt)}</li> : null}
            {offer.state === "failed" && offer.verification.lastFailureAt ? <li>Failed a check on {date(offer.verification.lastFailureAt)}</li> : null}
            {offer.successRate ? (
              <li>
                {offer.successRate.successes} of {plural(offer.successRate.sample, "check")} worked ({offer.successRate.percent}%)
              </li>
            ) : null}
            {restriction ? <li>{restriction}</li> : null}
            {offer.expiresAt ? <li>{expired ? "Expired" : "Expires"} {date(offer.expiresAt)}</li> : null}
          </ul>
          {votes > 0 && !expired ? (
            <p className="mt-2 text-sm text-info-fg">
              Shopper feedback: {plural(offer.votes.worked, "said it worked", "said it worked")}, {plural(offer.votes.failed, "said it didn't", "said it didn't")}. Feedback is not verification.
            </p>
          ) : null}
        </div>

        {!expired ? (
          <div className="sm:w-40 sm:shrink-0">
            {offer.hasCode ? (
              <ShowCodeLink revealHref={offer.revealHref} outHref={offer.outHref} ariaLabel={actionLabel} className={buttonClasses("primary", "md", "w-full")}>
                Show Code
              </ShowCodeLink>
            ) : (
              <GetDealLink href={offer.outHref} ariaLabel={actionLabel} className={buttonClasses("outline", "md", "w-full")}>
                Get Deal
              </GetDealLink>
            )}
            <SaveButton kind="coupon" id={offer.offerId} label={`${offer.title}, ${storeName}`} className="mt-2 w-full [&>button]:w-full" />
          </div>
        ) : null}
      </div>

      {hasDetails || offer.history.length > 0 ? (
        <details className="group border-t border-border">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium text-brand-700 sm:px-5">
            {offer.history.length > 0 ? `Details and verification history (${offer.history.length})` : "Details"}
          </summary>
          <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2 sm:px-5">
            <OfferConditions offer={offer} />
            {offer.history.length > 0 ? (
              <div>
                <h4 className="text-sm font-medium text-heading">Verification history</h4>
                <ol className="mt-1 space-y-1 text-sm text-muted-strong">
                  {offer.history.map((e) => (
                    <li key={`${e.at}-${e.source}`}>
                      <time dateTime={e.at}>{date(e.at)}</time>: {historyText(e)}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </div>
        </details>
      ) : null}
    </article>
  );
}
