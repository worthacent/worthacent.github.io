import { Flame, Star } from "lucide-react";
import Link from "next/link";
import { entityHref, isRouteShown, type NavOptions } from "@/config/navigation";
import type { DealCardData } from "@/features/home/types";
import { formatMoney } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { ProductVisual } from "./product-visual";
import { RelativeTime } from "./relative-time";

export function DealPrice({ deal, size = "md" }: { deal: DealCardData; size?: "md" | "lg" }) {
  if (deal.saleMinor === undefined) return null;
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={size === "lg" ? "text-xl font-bold text-heading" : "text-lg font-bold text-heading"}>
        <span className="sr-only">Price: </span>
        {formatMoney(deal.saleMinor, deal.currency)}
      </span>
      {deal.originalMinor !== undefined && deal.originalMinor > deal.saleMinor ? (
        <del className="text-sm text-muted">
          <span className="sr-only">Original price: </span>
          {formatMoney(deal.originalMinor, deal.currency)}
        </del>
      ) : null}
      {deal.discountPercent !== undefined ? (
        <span className="rounded bg-danger-bg px-1.5 py-0.5 text-xs font-bold text-danger-fg">
          −{deal.discountPercent}%<span className="sr-only"> off</span>
        </span>
      ) : null}
    </p>
  );
}

export function DealLabels({ labels }: { labels: string[] }) {
  if (!labels.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {labels.slice(0, 2).map((l) => (
        <Badge key={l} tone="featured" icon={/hot/i.test(l) ? <Flame aria-hidden="true" className="size-3.5" /> : <Star aria-hidden="true" className="size-3.5" />}>
          {l}
        </Badge>
      ))}
    </div>
  );
}

/** Where a deal card leads: the override (previews), else the deal page once it exists (Phase 6), else nowhere. */
export type DealHref = (deal: DealCardData) => string;
export function dealCardHref(deal: DealCardData, nav: NavOptions, hrefFor?: DealHref): string | undefined {
  if (hrefFor) return hrefFor(deal);
  return isRouteShown("deal", nav) ? entityHref("deal", { slug: deal.slug }, nav) : undefined;
}

/**
 * Product deal card (§8 Section 7). Prices only as stored; the percentage only
 * when computed from both prices. Get Deal leads to the deal
 * page (Phase 6), which explains the offer before the merchant click-out.
 * One link per card (44px), so screen-reader and touch users get one target.
 * Previews pass `hrefFor` so links reach preview pages (never a planned
 * production route that would 404).
 */
export function DealCard({ deal, nav, hrefFor }: { deal: DealCardData; nav: NavOptions; hrefFor?: DealHref }) {
  const href = dealCardHref(deal, nav, hrefFor);
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-card border border-border bg-white">
      <ProductVisual image={deal.image} sizes="(min-width: 1024px) 280px, 70vw" className="aspect-[4/3] border-b border-border" />
      <div className="flex flex-1 flex-col p-4">
        <DealLabels labels={deal.labels} />
        <p className="mt-2 truncate text-xs font-medium text-muted-strong">{deal.store.name}</p>
        <h3 className="mt-1 line-clamp-2 text-sm leading-snug font-semibold text-heading">{deal.title}</h3>
        <div className="mt-2">
          <DealPrice deal={deal} />
        </div>
        <p className="mt-1 text-xs text-muted">
          <RelativeTime iso={deal.publishedAt} prefix="Posted" />
        </p>
        {href ? (
          <div className="mt-auto pt-3">
            <Link
              href={href}
              className={buttonClasses("primary", "md", "w-full")}
              aria-label={`Get deal: ${deal.title}, ${deal.store.name}`}
            >
              Get Deal
            </Link>
          </div>
        ) : null}
      </div>
    </article>
  );
}

/** Compact feed row (§8 Section 8). */
export function DealRow({ deal, nav, hrefFor }: { deal: DealCardData; nav: NavOptions; hrefFor?: DealHref }) {
  const href = dealCardHref(deal, nav, hrefFor);
  return (
    <article className="flex gap-3 rounded-card border border-border bg-white p-3 sm:gap-4 sm:p-4">
      <ProductVisual image={deal.image} sizes="112px" className="size-20 shrink-0 rounded-control border border-border sm:size-28" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-xs font-medium text-muted-strong">{deal.store.name}</p>
        <h3 className="mt-0.5 line-clamp-2 text-sm leading-snug font-semibold text-heading sm:text-base">{deal.title}</h3>
        <div className="mt-1">
          <DealPrice deal={deal} />
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs text-muted">
            <RelativeTime iso={deal.publishedAt} prefix="Posted" />
          </p>
          {href ? (
            <Link
              href={href}
              className={buttonClasses("outline", "md")}
              aria-label={`Get deal: ${deal.title}, ${deal.store.name}`}
            >
              Get Deal
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}
