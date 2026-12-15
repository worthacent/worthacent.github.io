"use client";

import type { MouseEvent, ReactNode } from "react";

/**
 * Show Code (§12, D-009, D-063). The link's own href is the reveal URL
 * (`/store/{slug}/?offer={id}`), so the code is never lost:
 * - JavaScript, popup allowed: the reveal opens in a NEW tab, and THIS tab
 *   goes to the outbound redirect (`/out/c/{id}/`, merchant destination).
 * - Popup blocked (window.open returns null): the link is followed normally,
 *   so the code opens in this tab with a clear "Shop at {Store}" link.
 * - No JavaScript, or a modified click (new tab, new window): the browser
 *   opens the reveal URL; nothing is redirected.
 * The code is never copied automatically.
 */
export function ShowCodeLink({
  revealHref,
  outHref,
  className,
  ariaLabel,
  children,
}: {
  revealHref: string;
  outHref: string;
  className?: string;
  ariaLabel: string;
  children: ReactNode;
}) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const tab = window.open(new URL(revealHref, window.location.href).href, "_blank");
    if (!tab) return; // Blocked: follow the link, the reveal opens here instead.
    try {
      tab.opener = null;
    } catch {
      // Some browsers make opener read-only; the reveal page never uses it.
    }
    e.preventDefault();
    window.location.assign(outHref);
  };
  return (
    <a href={revealHref} rel="nofollow" onClick={onClick} className={className} aria-label={ariaLabel} data-show-code="">
      {children}
    </a>
  );
}

/**
 * Get Deal (§13, D-063): opens the outbound redirect in a new tab; this page
 * stays open. No code is shown, because the offer has none.
 */
export function GetDealLink({ href, className, ariaLabel, children }: { href: string; className?: string; ariaLabel: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="nofollow sponsored noopener" className={className} aria-label={ariaLabel} data-get-deal="">
      {children}
    </a>
  );
}
