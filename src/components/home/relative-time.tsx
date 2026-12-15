"use client";

import { useSyncExternalStore } from "react";
import { formatDate, formatDateTime, formatRelativeTime } from "@/lib/format";

/*
 * "2 hours ago" computed in the BROWSER (PHASE3_PROPOSAL §5). The server and
 * the hydration pass render the absolute date, so cached HTML is never wrong
 * and hydration never mismatches; the relative label appears after hydration
 * and updates once a minute.
 */
let minute = 0;
let timer: number | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (timer === undefined) {
    timer = window.setInterval(() => listeners.forEach((l) => l()), 60_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== undefined) {
      window.clearInterval(timer);
      timer = undefined;
    }
  };
}

/** Stable within a minute, as useSyncExternalStore requires. */
function getSnapshot(): number {
  const m = Math.floor(Date.now() / 60_000);
  if (m !== minute) minute = m;
  return minute;
}

const getServerSnapshot = () => 0;

export function RelativeTime({ iso, prefix, className }: { iso: string; prefix?: string; className?: string }) {
  const nowMinute = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const date = new Date(iso);
  const label = nowMinute === 0 ? formatDate(date) : formatRelativeTime(date, new Date(nowMinute * 60_000));
  return (
    <time dateTime={iso} title={formatDateTime(date)} className={className}>
      {prefix ? `${prefix} ` : null}
      {label}
    </time>
  );
}
