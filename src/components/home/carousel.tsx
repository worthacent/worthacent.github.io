"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * Horizontal row with previous/next buttons (no autoplay, WCAG 2.2.2).
 * Items stay in normal tab order; touch users swipe (scroll-snap). Buttons are
 * disabled at the ends. Smooth scrolling is skipped under reduced motion.
 */
export function Carousel({ label, children, itemCount }: { label: string; children: ReactNode; itemCount: number }) {
  const listRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: itemCount <= 1 });

  const measure = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const frame = window.requestAnimationFrame(measure);
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.cancelAnimationFrame(frame);
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const move = (dir: 1 | -1) => {
    const el = listRef.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: reduce ? "auto" : "smooth" });
  };

  const button =
    "inline-flex size-11 items-center justify-center rounded-full border border-border-control bg-white text-heading hover:border-brand-700 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border-control disabled:hover:text-heading";

  return (
    <div>
      <div className="mb-3 flex justify-end gap-2" data-carousel-controls>
        <button type="button" className={button} aria-label={`Previous ${label}`} disabled={edges.start} onClick={() => move(-1)}>
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <button type="button" className={button} aria-label={`Next ${label}`} disabled={edges.end} onClick={() => move(1)}>
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>
      <ul
        ref={listRef}
        aria-label={label}
        className={cn("relative -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0")}
      >
        {children}
      </ul>
    </div>
  );
}
