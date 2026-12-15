"use client";

import { useId, useMemo, useState } from "react";
import type { DealView, OfferView } from "@/features/store-page/types";
import { formatDate } from "@/lib/format";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { GetDealLink } from "./offer-links";
import { OfferCard } from "./offer-card";

type TypeFilter = "all" | "codes" | "deals";
type DiscountFilter = "all" | OfferView["discountKind"];
type Sort = "recommended" | "newest" | "ending" | "verified";

const DISCOUNT_LABELS: Record<OfferView["discountKind"], string> = {
  percent: "% off",
  amount: "$ off",
  free_shipping: "Free shipping",
  other: "Other offers",
};
const SORT_LABELS: Record<Sort, string> = {
  recommended: "Recommended",
  newest: "Newest",
  ending: "Ending soon",
  verified: "Recently verified",
};
const INITIAL = 8;

const t = (iso?: string) => (iso ? new Date(iso).getTime() : undefined);

export function sortOffers(list: OfferView[], sort: Sort): OfferView[] {
  if (sort === "recommended") return list;
  const copy = [...list];
  if (sort === "newest") copy.sort((a, b) => (t(b.createdAt) ?? 0) - (t(a.createdAt) ?? 0));
  if (sort === "ending") copy.sort((a, b) => (t(a.expiresAt) ?? Infinity) - (t(b.expiresAt) ?? Infinity));
  if (sort === "verified") copy.sort((a, b) => (t(b.verification.lastSuccessAt) ?? 0) - (t(a.verification.lastSuccessAt) ?? 0));
  return copy;
}

function Section({
  id,
  title,
  intro,
  items,
  empty,
  storeName,
}: {
  id: string;
  title: string;
  intro?: string;
  items: { key: string; node: React.ReactNode }[];
  empty?: string;
  storeName: string;
}) {
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, INITIAL);
  const hidden = items.length - shown.length;
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <h2 id={`${id}-title`} className="text-h3 text-heading">
        {title}
      </h2>
      {intro ? <p className="mt-1 text-sm text-muted-strong">{intro}</p> : null}
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-muted-strong">{empty}</p>
      ) : (
        <>
          <ul id={listId} className="mt-3 space-y-3" aria-label={`${title} (${storeName})`}>
            {shown.map((i) => (
              <li key={i.key}>{i.node}</li>
            ))}
          </ul>
          {hidden > 0 || expanded ? (
            items.length > INITIAL ? (
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={listId}
                onClick={() => setExpanded((v) => !v)}
                className={buttonClasses("secondary", "md", "mt-3 w-full sm:w-auto")}
              >
                {expanded ? "Show fewer" : `Show ${hidden} more`}
              </button>
            ) : null
          ) : null}
        </>
      )}
    </section>
  );
}

export function DealRow({ deal, storeName }: { deal: DealView; storeName: string }) {
  const money = (m?: number) => (m === undefined ? undefined : new Intl.NumberFormat("en-US", { style: "currency", currency: deal.price?.currency ?? "USD" }).format(m / 100));
  const sale = money(deal.price?.saleMinor);
  const original = money(deal.price?.originalMinor);
  return (
    <article className="flex flex-col gap-3 rounded-card border border-border bg-white p-4 sm:flex-row sm:items-center sm:p-5" data-deal-id={deal.dealId}>
      <p className="shrink-0 text-xl font-extrabold text-brand-700 sm:w-28">{deal.headline}</p>
      <div className="min-w-0 flex-1">
        <h3 className="text-base font-semibold text-heading">{deal.title}</h3>
        <p className="text-sm text-muted-strong">{deal.productName}</p>
        <ul className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted-strong">
          {sale ? (
            <li>
              {sale}
              {original && deal.discountPercent !== undefined ? (
                <>
                  {" "}
                  <span className="line-through">{original}</span>
                </>
              ) : null}
            </li>
          ) : null}
          {deal.expiresAt ? <li>Ends {formatDate(new Date(deal.expiresAt))}</li> : null}
        </ul>
      </div>
      <GetDealLink href={deal.outHref} ariaLabel={`Get Deal: ${deal.title}, ${storeName}`} className={buttonClasses("outline", "md", "w-full sm:w-40")}>
        Get Deal
      </GetDealLink>
    </article>
  );
}

/**
 * The offer listings with type and discount filters and sorting (§10). Every
 * offer is in the server HTML; filtering and sorting happen in the browser.
 */
export function OfferBrowser({
  storeName,
  verified,
  other,
  codeless,
  deals,
}: {
  storeName: string;
  verified: OfferView[];
  other: OfferView[];
  codeless: OfferView[];
  deals: DealView[];
}) {
  const [type, setType] = useState<TypeFilter>("all");
  const [discount, setDiscount] = useState<DiscountFilter>("all");
  const [sort, setSort] = useState<Sort>("recommended");
  const filterId = useId();

  const all = useMemo(() => [...verified, ...other, ...codeless], [verified, other, codeless]);
  const kinds = useMemo(() => (Object.keys(DISCOUNT_LABELS) as OfferView["discountKind"][]).filter((k) => all.some((o) => o.discountKind === k)), [all]);
  const total = all.length + deals.length;
  const filtered = type !== "all" || discount !== "all";

  const keep = (o: OfferView) => (type === "all" || (type === "codes") === o.hasCode) && (discount === "all" || o.discountKind === discount);
  const card = (o: OfferView) => ({ key: o.offerId, node: <OfferCard offer={o} storeName={storeName} /> });
  const showDeals = type !== "codes" && discount === "all";
  const noMatch = "No offers match these filters.";
  const verifiedItems = sortOffers(verified.filter(keep), sort).map(card);
  const otherItems = sortOffers(other.filter(keep), sort).map(card);
  const dealItems = [
    ...sortOffers(codeless.filter(keep), sort).map(card),
    ...(showDeals ? deals.map((d) => ({ key: `deal-${d.dealId}`, node: <DealRow deal={d} storeName={storeName} /> })) : []),
  ];
  const shownSection = (n: number, all: number) => (filtered ? n > 0 : all > 0);

  const select = "h-11 rounded-control border border-border-control bg-white px-3 text-sm text-heading";

  return (
    <div className="space-y-8">
      {total > 1 ? (
        <div role="group" aria-label="Filter and sort offers" className="flex flex-wrap items-end gap-3 rounded-card border border-border bg-bg-alt p-3">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${filterId}-type`} className="text-xs font-medium text-muted-strong">
              Coupon type
            </label>
            <select id={`${filterId}-type`} value={type} onChange={(e) => setType(e.target.value as TypeFilter)} className={select}>
              <option value="all">All offers</option>
              <option value="codes">Coupon codes</option>
              <option value="deals">Deals (no code)</option>
            </select>
          </div>
          {kinds.length > 1 ? (
            <div className="flex flex-col gap-1">
              <label htmlFor={`${filterId}-discount`} className="text-xs font-medium text-muted-strong">
                Discount type
              </label>
              <select id={`${filterId}-discount`} value={discount} onChange={(e) => setDiscount(e.target.value as DiscountFilter)} className={select}>
                <option value="all">All discounts</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {DISCOUNT_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="flex flex-col gap-1">
            <label htmlFor={`${filterId}-sort`} className="text-xs font-medium text-muted-strong">
              Sort by
            </label>
            <select id={`${filterId}-sort`} value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={select}>
              {(Object.keys(SORT_LABELS) as Sort[]).map((s) => (
                <option key={s} value={s}>
                  {SORT_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          {filtered ? (
            <button
              type="button"
              onClick={() => {
                setType("all");
                setDiscount("all");
              }}
              className={cn(buttonClasses("ghost", "md"), "text-brand-700")}
            >
              Clear filters
            </button>
          ) : null}
        </div>
      ) : null}

      {shownSection(verifiedItems.length, verified.length) ? (
        <Section
          id="verified-codes"
          title={`Verified ${storeName} coupon codes`}
          storeName={storeName}
          items={verifiedItems}
          empty={noMatch}
        />
      ) : null}
      {shownSection(otherItems.length, other.length) ? (
        <Section
          id="other-codes"
          title={verified.length > 0 ? `More ${storeName} coupon codes` : `${storeName} coupon codes`}
          intro="Each code shows its current verification status. Codes that are not verified yet may not work."
          storeName={storeName}
          items={otherItems}
          empty={noMatch}
        />
      ) : null}
      {shownSection(dealItems.length, codeless.length + deals.length) ? (
        <Section
          id="deals"
          title={`${storeName} deals`}
          intro="These offers need no code. Get Deal opens the offer in a new tab."
          storeName={storeName}
          items={dealItems}
          empty={noMatch}
        />
      ) : null}
      {filtered && verifiedItems.length + otherItems.length + dealItems.length === 0 ? (
        <p role="status" className="text-sm text-muted-strong">{noMatch}</p>
      ) : null}
    </div>
  );
}
