import { BadgeCheck, CircleX, MessageCircle, PlusCircle } from "lucide-react";
import { ACTIVITY_LABELS, activityTone, type StatusTone } from "@/features/home/labels";
import type { ActivityEvent } from "@/features/home/types";
import { cn } from "@/components/ui/cn";
import { MerchantLogo } from "@/components/ui/merchant-logo";
import { RelativeTime } from "./relative-time";
import { ShowMoreList } from "./show-more";

/**
 * Semantic status colours (owner, Phase 3 review): green = successful
 * verification, red = failed verification, amber = outdated verification,
 * gray = not verified yet, blue = shopper feedback. Colour is never the only
 * signal: every row also has its own icon and wording.
 */
export const TONE_CLASS: Record<StatusTone, string> = {
  success: "bg-success-bg text-success-fg",
  danger: "bg-danger-bg text-danger-fg",
  warning: "bg-featured-bg text-featured-fg",
  neutral: "bg-neutral-bg text-neutral-fg",
  info: "bg-info-bg text-info-fg",
};

/**
 * Recent activity from genuine records only (§8 Section 2, P3-4). A static
 * ordered list, not a live region. Confirmed verification, shopper feedback
 * and new offers are worded, iconed and coloured differently. Never shows
 * codes or personal information. Below 768px the first 3 rows are shown, with
 * a "Show more" button for the rest.
 */
export function ActivityPanel({ events, mobileInitial = 3 }: { events: ActivityEvent[]; mobileInitial?: number }) {
  return (
    <section aria-labelledby="home-activity-title" className="rounded-card border border-border bg-white p-4 shadow-float sm:p-5">
      <h2 id="home-activity-title" className="text-h3 text-heading">
        Recent verification activity
      </h2>
      <ShowMoreList
        ordered
        noun="updates"
        initial={mobileInitial}
        className="mt-2 [&>li+li]:border-t [&>li+li]:border-border"
        itemClassName="flex gap-3 py-2.5"
        buttonClassName="mt-2"
        items={events.map((e) => {
          const meta = ACTIVITY_LABELS[e.kind];
          const Icon = meta.family === "feedback" ? MessageCircle : meta.family === "new" ? PlusCircle : meta.positive ? BadgeCheck : CircleX;
          return {
            key: e.id,
            node: (
              <>
                <MerchantLogo name={e.store.name} src={e.store.logoUrl} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-heading">{e.store.name}</span>
                    <RelativeTime iso={e.at} className="shrink-0 text-xs text-muted" />
                  </p>
                  <p className="truncate text-sm text-muted-strong">{e.offerTitle}</p>
                  <p className={cn("mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", TONE_CLASS[activityTone(e.kind)])}>
                    <Icon aria-hidden="true" className="size-3.5 shrink-0" />
                    {meta.text}
                  </p>
                </div>
              </>
            ),
          };
        })}
      />
    </section>
  );
}
