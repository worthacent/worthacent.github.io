import { Star } from "lucide-react";
import Link from "next/link";
import { entityHref, isRouteShown, type NavOptions } from "@/config/navigation";
import type { ReviewCardData } from "@/features/home/types";
import { formatDate } from "@/lib/format";
import { MerchantLogo } from "@/components/ui/merchant-logo";

/** Approved, genuine reviews only (§8 Section 9). Stars are decorative; the rating is also text. */
export function ReviewCard({ review, nav }: { review: ReviewCardData; nav: NavOptions }) {
  const linked = isRouteShown("storeReviews", nav);
  return (
    <article className="flex h-full flex-col rounded-card border border-border bg-white p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <MerchantLogo name={review.store.name} src={review.store.logoUrl} size={36} />
        <p className="min-w-0 truncate text-sm font-semibold text-heading">{review.store.name}</p>
      </div>
      <p className="mt-3 flex items-center gap-2">
        <span className="flex" aria-hidden="true">
          {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} className={i <= review.rating ? "size-4 fill-featured text-featured" : "size-4 text-border-control"} />
          ))}
        </span>
        <span className="text-sm font-medium text-heading">{review.rating} out of 5</span>
      </p>
      <h3 className="mt-2 line-clamp-2 text-base leading-snug font-semibold text-heading">{review.title}</h3>
      <p className="mt-1 text-sm text-muted-strong">{review.excerpt}</p>
      <p className="mt-auto pt-3 text-xs text-muted">
        {review.reviewerName} · <time dateTime={review.publishedAt}>{formatDate(new Date(review.publishedAt))}</time>
      </p>
      {linked ? (
        <Link href={entityHref("storeReviews", { slug: review.store.slug }, nav)} className="mt-2 inline-flex min-h-6 items-center self-start text-sm font-medium text-brand-700 hover:underline">
          Read full review <span aria-hidden="true">→</span>
        </Link>
      ) : null}
    </article>
  );
}
