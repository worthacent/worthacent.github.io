import Link from "next/link";
import { isRouteShown, routeHref, type NavOptions } from "@/config/navigation";
import type { StoreCardData } from "@/features/home/types";
import { cn } from "@/components/ui/cn";
import { MerchantLogo } from "@/components/ui/merchant-logo";
import { RelativeTime } from "@/components/home/relative-time";

/**
 * Directory and search store card (§15): logo (initials until logo rights are
 * confirmed), name, domain and the store's LIVE active and verified coupon
 * counts. A store without active coupons says so in words; it never shows
 * an invented figure. "Best" is only ever the top-ranked VERIFIED offer.
 */
export function DirectoryStoreCard({ store, nav, href }: { store: StoreCardData; nav: NavOptions; href?: string }) {
  const target = href ?? (isRouteShown("store", nav) ? routeHref("store", { slug: store.slug }) : undefined);
  const body = (
    <>
      <div className="flex items-center gap-3">
        <MerchantLogo name={store.name} src={store.logoUrl} size={48} />
        <div className="min-w-0 flex-1">
          <h3 className="text-base leading-snug font-semibold [overflow-wrap:anywhere] text-heading">
            <span className="line-clamp-2">{store.name}</span>
          </h3>
          {store.domain ? <p className="truncate text-sm text-muted-strong">{store.domain}</p> : null}
        </div>
      </div>
      <div className="mt-3 border-t border-border pt-3 text-sm">
        {store.activeCoupons > 0 ? (
          <p className="text-muted-strong">
            <span className="font-semibold text-heading">{store.activeCoupons}</span> active {store.activeCoupons === 1 ? "code" : "codes"}
            {store.verifiedCoupons > 0 ? (
              <>
                {" "}
                · <span className="font-semibold text-success-fg">{store.verifiedCoupons}</span> verified
              </>
            ) : null}
          </p>
        ) : (
          <p className="text-muted">No active codes right now</p>
        )}
        {store.bestOfferLabel ? (
          <p className="mt-1 text-muted-strong">
            Best verified: <span className="font-semibold text-brand-700">{store.bestOfferLabel}</span>
          </p>
        ) : null}
        {store.lastVerifiedAt ? (
          <p className="mt-1 text-xs text-muted">
            <RelativeTime iso={store.lastVerifiedAt} prefix="Last verified" />
          </p>
        ) : null}
      </div>
    </>
  );
  const box = "block h-full rounded-card border border-border bg-white p-4";
  return target ? (
    <Link href={target} className={cn(box, "transition-colors hover:border-brand-700 hover:shadow-float")}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

export function StoreGrid({ stores, nav, hrefFor }: { stores: StoreCardData[]; nav: NavOptions; hrefFor?: (slug: string) => string }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {stores.map((s) => (
        <li key={s.id}>
          <DirectoryStoreCard store={s} nav={nav} {...(hrefFor ? { href: hrefFor(s.slug) } : {})} />
        </li>
      ))}
    </ul>
  );
}
