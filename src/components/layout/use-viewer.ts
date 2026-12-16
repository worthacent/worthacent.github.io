"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { hasSignedInHint } from "@/features/accounts/hint-cookie";
import type { NavUser } from "./types";

/*
 * The header stays mounted when signing in or out redirects on the client, so
 * the signed-in hint is read again after every route change. The route comes
 * from <NavigationWatcher />, which each header renders inside its own
 * <Suspense>: reading the URL in the header itself would block prerendering of
 * cached pages (cacheComponents).
 */
const listeners = new Set<() => void>();
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}
const readHint = () => hasSignedInHint(document.cookie);
const serverHint = () => false;

/** Renders nothing; tells useViewer that the route changed. Wrap in <Suspense fallback={null}>. */
export function NavigationWatcher() {
  const pathname = usePathname();
  useEffect(() => {
    for (const notify of listeners) notify();
  }, [pathname]);
  return null;
}

/**
 * The signed-in member for the header of cached pages (D-071). Asks
 * /api/account/me/ only when the signed-in hint cookie is present, so guests
 * make no request. The server re-checks the session on every protected action.
 */
export function useViewer(enabled: boolean): NavUser | undefined {
  const signedIn = useSyncExternalStore(subscribe, readHint, serverHint);
  const [user, setUser] = useState<NavUser>();
  useEffect(() => {
    if (!enabled || !signedIn) return;
    const controller = new AbortController();
    fetch("/api/account/me/", { cache: "no-store", credentials: "same-origin", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { user?: NavUser | null } | null) => setUser(body?.user ?? undefined))
      .catch(() => {});
    return () => controller.abort();
  }, [enabled, signedIn]);
  return enabled && signedIn ? user : undefined;
}
