"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * Footer link group: an accordion below 768px (D-033, COMPETITOR_ANALYSIS §12.5),
 * always open from 768px up. The heading is a real heading on both layouts.
 */
export function FooterGroup({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className="border-b border-border md:border-0">
      <h2 className="text-sm font-semibold text-heading">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="flex min-h-12 w-full items-center justify-between text-left md:hidden"
        >
          {title}
          <ChevronDown aria-hidden="true" className={cn("size-5 text-muted-strong transition-transform", open && "rotate-180")} />
        </button>
        <span className="hidden md:block">{title}</span>
      </h2>
      <div id={id} className={cn("pb-3 md:block md:pt-3 md:pb-0", open ? "block" : "hidden")}>
        {children}
      </div>
    </section>
  );
}
