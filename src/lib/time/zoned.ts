/**
 * Converts between the admin forms' `datetime-local` values ("2026-12-31T23:59",
 * no zone) and UTC instants, in the site's display time zone (config/market.ts,
 * America/New_York). Staff enter and read times in that zone; storage stays UTC.
 * Intl applies the zone's daylight-saving rules. Client-safe and pure.
 */
import { DEFAULT_MARKET } from "@/config/market";

const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function zoneParts(at: Date, timeZone: string): Record<string, number> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const out: Record<string, number> = {};
  for (const p of parts) if (p.type !== "literal") out[p.type] = Number(p.value);
  return out;
}

/** Offset of `timeZone` from UTC at `at`, in milliseconds (negative west of UTC). */
function zoneOffset(at: Date, timeZone: string): number {
  const p = zoneParts(at, timeZone);
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/**
 * "YYYY-MM-DDTHH:mm" read as a wall-clock time in `timeZone`, or null when the
 * value is malformed or names a time that does not exist (the spring-forward gap).
 */
export function localInputToDate(value: string, timeZone = DEFAULT_MARKET.displayTimeZone): Date | null {
  const m = LOCAL_PATTERN.exec(value.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  // Two passes settle the offset across a daylight-saving change.
  let guess = wall - zoneOffset(new Date(wall), timeZone);
  guess = wall - zoneOffset(new Date(guess), timeZone);
  const result = new Date(guess);
  return dateToLocalInput(result, timeZone) === value.trim() ? result : null;
}

/** A UTC instant as the `datetime-local` value staff see in `timeZone`. */
export function dateToLocalInput(date: Date, timeZone = DEFAULT_MARKET.displayTimeZone): string {
  const p = zoneParts(date, timeZone);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${two(p.month!)}-${two(p.day!)}T${two(p.hour!)}:${two(p.minute!)}`;
}
