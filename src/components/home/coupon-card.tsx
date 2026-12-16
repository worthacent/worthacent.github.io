import { Award, Star } from "lucide-react";
import Link from "next/link";
import { entityHref, isRouteShown, type NavOptions } from "@/config/navigation";
import { discountHeadline, restrictionLine } from "@/features/home/labels";
import type { CouponCardData } from "@/features/home/types";
import { formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { MerchantLogo } from "@/components/ui/merchant-logo";
import { VerificationBadge } from "@/components/ui/verification-badge";
import { RelativeTime } from "./relative-time";

/**
 * Homepage coupon card, compact variant of §11. The code is never on the page.
 * Show Code / Get Deal need the Phase 4 reveal and click-out flow (D-009), so
 * production renders no action button until then; once store pages exist the
 * card links to the store. The development preview passes `actionsAvailable`
 * to review the final layout with links to the planned routes.
 */
export function CouponCard({
  coupon,
  nav,
  actionsAvailable = false,
  storeHrefFor,
}: {
  coupon: CouponCardData;
  nav: NavOptions;
  actionsAvailable?: boolean;
  /** Previews: where the store link goes (a preview page, never a production route with a sample slug). */
  storeHrefFor?: (slug: string) => string;
}) {
  const restriction = restrictionLine(coupon);
  const storeHref = storeHrefFor
    ? storeHrefFor(coupon.store.slug)
    : isRouteShown("store", nav)
      ? entityHref("store", { slug: coupon.store.slug }, nav)
      : undefined;
  return (
    <article
      className={cn(
        "flex h-full flex-col rounded-card border bg-white p-4 sm:p-5",
        coupon.pinned ? "border-featured ring-1 ring-featured" : "border-border",
      )}
    >
      <div className="flex items-center gap-3">
        <MerchantLogo name={coupon.store.name} src={coupon.store.logoUrl} size={40} />
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-heading">{coupon.store.name}</p>
        {coupon.pinned ? (
          <Badge tone="featured" icon={<Star aria-hidden="true" className="size-3.5" />}>
            Editor&apos;s pick
          </Badge>
        ) : coupon.staffPick ? (
          <Badge tone="featured" icon={<Award aria-hidden="true" className="size-3.5" />}>
            Staff pick
          </Badge>
        ) : null}
      </div>
      <p className="mt-4 text-2xl font-extrabold tracking-tight text-brand-700">{discountHeadline(coupon.offerType, coupon.discount)}</p>
      <h3 className="mt-1 line-clamp-2 text-base leading-snug font-semibold text-heading">{coupon.title}</h3>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <VerificationBadge state={coupon.verification} />
        {coupon.verification === "verified" && coupon.lastSuccessAt ? (
          <span className="text-xs text-muted">
            <RelativeTime iso={coupon.lastSuccessAt} prefix="Checked" />
          </span>
        ) : null}
      </div>
      <ul className="mt-3 space-y-1 text-sm text-muted-strong">
        {restriction ? <li>{restriction}</li> : null}
        {coupon.expiresAt ? (
          <li>
            Expires <time dateTime={coupon.expiresAt}>{formatDate(new Date(coupon.expiresAt))}</time>
          </li>
        ) : null}
      </ul>
      <div className="mt-auto pt-4">
        {actionsAvailable && storeHref ? (
          <Link
            href={`${storeHref}?offer=${coupon.offerId}`}
            className={buttonClasses(coupon.hasCode ? "primary" : "outline", "md", "w-full")}
            aria-label={`${coupon.hasCode ? "Show code" : "Get deal"}: ${coupon.title}, ${coupon.store.name}`}
          >
            {coupon.hasCode ? "Show Code" : "Get Deal"}
          </Link>
        ) : storeHref ? (
          <Link href={storeHref} className="inline-flex min-h-11 items-center text-sm font-medium text-brand-700 hover:underline">
            View offer at {coupon.store.name} <span aria-hidden="true">→</span>
          </Link>
        ) : null}
      </div>
    </article>
  );
}
