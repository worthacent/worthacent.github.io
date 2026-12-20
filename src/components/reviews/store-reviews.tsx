import Link from "next/link";
import type { StoreReviewsData } from "@/features/reviews/cached";
import { REVIEWS_PAGE_SIZE } from "@/features/reviews/repository";
import { formatDate } from "@/lib/format";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { MerchantLogo } from "@/components/ui/merchant-logo";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { StarRating } from "./star-rating";
import { ReportReview } from "./report-review";

/** /store/{slug}/reviews/ (§19): approved member reviews, average and distribution. */
export function StoreReviews({ data }: { data: StoreReviewsData }) {
  const { store, summary } = data;
  const pages = Math.max(1, Math.ceil(data.total / REVIEWS_PAGE_SIZE));
  return (
    <Container className="py-6 lg:py-8">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: store.name, href: `/store/${store.slug}/` }, { label: "Reviews" }]} />
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <MerchantLogo name={store.name} src={store.logoUrl} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="text-h1">{store.name} reviews</h1>
          <p className="mt-1 text-sm text-muted-strong">
            Written by WorthACent members and checked by a moderator before publishing. Reviewers are not verified purchasers.
          </p>
        </div>
        <ButtonLink href={`/submit-review/?store=${store.slug}`}>Write a review</ButtonLink>
      </div>

      {summary.count === 0 ? (
        <EmptyState className="mt-6 rounded-card border border-border bg-white" title={`No ${store.name} reviews yet`} description="Be the first to share your experience." />
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <section aria-labelledby="rating-summary" className="self-start rounded-card border border-border bg-white p-4">
            <h2 id="rating-summary" className="text-h3">Rating</h2>
            <StarRating value={summary.average ?? 0} size="size-5" className="mt-2" />
            <p className="mt-1 text-sm text-muted-strong">
              Average of {summary.count} approved {summary.count === 1 ? "review" : "reviews"}
            </p>
            <table className="mt-4 w-full text-sm">
              <caption className="sr-only">Number of reviews for each star rating</caption>
              <tbody>
                {([5, 4, 3, 2, 1] as const).map((n) => {
                  const c = summary.distribution[n];
                  const pct = summary.count ? Math.round((c / summary.count) * 100) : 0;
                  return (
                    <tr key={n}>
                      <th scope="row" className="w-14 py-1 text-left font-normal whitespace-nowrap">
                        {n} star{n === 1 ? "" : "s"}
                      </th>
                      <td className="py-1">
                        <span className="block h-2 rounded-full bg-bg-alt" aria-hidden="true">
                          <span className="block h-2 rounded-full bg-featured" style={{ width: `${pct}%` }} />
                        </span>
                      </td>
                      <td className="w-10 py-1 text-right tabular-nums">{c}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
          <section aria-labelledby="review-list">
            <h2 id="review-list" className="sr-only">
              Reviews
            </h2>
            <ol className="flex flex-col gap-3">
              {data.reviews.map((r) => (
                <li key={r.id}>
                  <article className="rounded-card border border-border bg-white p-4">
                    <StarRating value={r.rating} />
                    <h3 className="mt-2 font-semibold break-words text-heading">{r.title}</h3>
                    <p className="mt-1 text-sm break-words whitespace-pre-line">{r.body}</p>
                    <p className="mt-2 text-xs text-muted-strong">
                      {r.authorName} · <time dateTime={r.createdAt.toISOString()}>{formatDate(r.createdAt)}</time>
                      {r.edited ? " · edited" : ""}
                    </p>
                    {data.reportable ? <ReportReview reviewId={r.id} title={r.title} loginHref={`/login/?next=${encodeURIComponent(`/store/${store.slug}/reviews/`)}`} /> : null}
                  </article>
                </li>
              ))}
            </ol>
            <div className="mt-4">
              <Pagination current={data.page} total={pages} hrefFor={(p) => `/store/${store.slug}/reviews/${p > 1 ? `?page=${p}` : ""}`} />
            </div>
          </section>
        </div>
      )}
      <p className="mt-6">
        <Link href={`/store/${store.slug}/`} className="inline-flex min-h-11 items-center font-medium text-brand-700 underline underline-offset-2">
          Back to {store.name} coupons
        </Link>
      </p>
    </Container>
  );
}
