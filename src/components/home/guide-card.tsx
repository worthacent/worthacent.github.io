import Link from "next/link";
import { isRouteShown, routeHref, type NavOptions } from "@/config/navigation";
import type { GuideCardData } from "@/features/home/types";
import { formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";

/** Published articles only (§8 Section 11, D-047: Phase 8). */
export function GuideCard({ guide, nav, compact = false }: { guide: GuideCardData; nav: NavOptions; compact?: boolean }) {
  const href = isRouteShown("blogPost", nav) ? routeHref("blogPost", { slug: guide.slug }) : undefined;
  const title = href ? (
    <Link href={href} className="inline-block py-1 hover:text-brand-700 hover:underline">
      {guide.title}
    </Link>
  ) : (
    guide.title
  );
  if (compact) {
    return (
      <article>
        <h4 className="text-sm leading-snug font-semibold text-heading">{title}</h4>
        <p className="mt-0.5 text-xs text-muted">
          <time dateTime={guide.publishedAt}>{formatDate(new Date(guide.publishedAt))}</time>
        </p>
      </article>
    );
  }
  return (
    <article className="flex h-full flex-col rounded-card border border-border bg-white p-4 sm:p-5">
      <Badge tone={guide.kind === "research" ? "info" : "brand"} className="self-start">
        {guide.kind === "research" ? "Research" : "Shopping guide"}
      </Badge>
      <h3 className="mt-3 text-base leading-snug font-semibold text-heading">{title}</h3>
      <p className="mt-1 text-sm text-muted-strong">{guide.excerpt}</p>
      <p className="mt-auto pt-3 text-xs text-muted">
        <time dateTime={guide.publishedAt}>{formatDate(new Date(guide.publishedAt))}</time>
      </p>
    </article>
  );
}
