"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

export type ShowMoreItem = { key: string; node: ReactNode };

/**
 * A list that shows only the first `initial` items on small screens (below
 * the `md` breakpoint, 768px) with a "Show more" button (disclosure pattern:
 * `aria-expanded` + `aria-controls`). From `md` up every item is always shown
 * and the button is not rendered visibly, so the desktop layout is unchanged.
 * Every item is in the server HTML; nothing is fetched and no link to an
 * unbuilt page is added.
 */
export function ShowMoreList({
  items,
  initial,
  noun,
  ordered = false,
  className,
  itemClassName,
  buttonClassName,
}: {
  items: ShowMoreItem[];
  initial: number;
  /** Plural noun for the button, e.g. "stores": "Show 4 more stores". */
  noun: string;
  ordered?: boolean;
  className?: string;
  itemClassName?: string;
  buttonClassName?: string;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const List = ordered ? "ol" : "ul";
  const hiddenCount = Math.max(0, items.length - initial);
  return (
    <>
      <List id={id} className={className}>
        {items.map((item, i) => (
          <li key={item.key} className={cn(itemClassName, !expanded && i >= initial && "max-md:hidden")}>
            {item.node}
          </li>
        ))}
      </List>
      {hiddenCount > 0 ? (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((v) => !v)}
          className={cn(
            "mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-control border border-border-control bg-white px-4 text-sm font-medium text-heading hover:border-brand-700 hover:text-brand-700 md:hidden",
            buttonClassName,
          )}
        >
          {expanded ? `Show fewer ${noun}` : `Show ${hiddenCount} more ${noun}`}
        </button>
      ) : null}
    </>
  );
}
