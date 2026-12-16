import Link from "next/link";
import { entityHref, isRouteShown, type NavOptions } from "@/config/navigation";
import type { StoreCardData } from "@/features/home/types";
import { cn } from "@/components/ui/cn";
import { MerchantLogo } from "@/components/ui/merchant-logo";
import { RelativeTime } from "./relative-time";

/**
 * Merchant card (§8 Section 4). The whole card is one link once store pages
 * exist (Phase 4); until then it is plain information (P3-2). No tester names.
 */
export function StoreCard({ store, nav, headingLevel = 3 }: { store: StoreCardData; nav: NavOptions; headingLevel?: 3 | 4 }) {
  const Heading = headingLevel === 3 ? "h3" : "h4";
  const linked = isRouteShown("store", nav);
  const body = store.profile ? (
    <>
      {/* Profile cards (reference preview): every logo, square or wide, in the same full-width box. */}
      <MerchantLogo name={store.name} src={store.logoUrl} size={56} wide />
      <Heading className="mt-3 text-base leading-snug font-semibold [overflow-wrap:anywhere] text-heading" title={store.name}>
        <span className="line-clamp-2">{store.name}</span>
      </Heading>
      {store.domain ? <p className="mt-1 truncate text-sm font-medium text-brand-700">{store.domain}</p> : null}
      <p className="mt-1 line-clamp-3 text-sm text-muted-strong">{store.profile.description}</p>
    </>
  ) : (
    <>
      {/* 360–639px (two narrow columns): logo above the name, so the name gets the full card width. */}
      <div className="flex items-center gap-3 min-[360px]:max-sm:flex-col min-[360px]:max-sm:items-start min-[360px]:max-sm:gap-2">
        <MerchantLogo name={store.name} src={store.logoUrl} size={44} />
        <Heading className="min-w-0 text-base leading-snug font-semibold [overflow-wrap:anywhere] text-heading" title={store.name}>
          <span className="line-clamp-2">{store.name}</span>
        </Heading>
      </div>
      <OfferFigures store={store} />
    </>
  );
  const box = "block h-full rounded-card border border-border bg-white p-4";
  return linked ? (
    <Link href={entityHref("store", { slug: store.slug }, nav)} className={cn(box, "transition-colors hover:border-brand-700 hover:shadow-float")}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** Offer figures from the store's genuine records (production). */
function OfferFigures({ store }: { store: StoreCardData }) {
  return (
    <>
      <p className="mt-3 text-sm text-muted-strong">
        <span className="font-semibold text-heading">{store.activeCoupons}</span> {store.activeCoupons === 1 ? "code" : "codes"}
        {store.verifiedCoupons > 0 ? (
          <>
            {" "}
            · <span className="font-semibold text-success-fg">{store.verifiedCoupons}</span> verified
          </>
        ) : null}
      </p>
      {store.bestOfferLabel ? (
        <p className="mt-1 text-sm text-muted-strong">
          Best: <span className="font-semibold text-brand-700">{store.bestOfferLabel}</span>
        </p>
      ) : null}
      {store.lastVerifiedAt ? (
        <p className="mt-1 text-xs text-muted">
          <RelativeTime iso={store.lastVerifiedAt} prefix="Last verified" />
        </p>
      ) : null}
    </>
  );
}
