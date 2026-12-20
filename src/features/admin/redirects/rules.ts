import { INTERNAL_PATH_PATTERN } from "@/features/admin/model";

/**
 * Path rules for staff-managed redirects and canonical paths (Phase 8E,
 * D-081). Browser-safe and pure, so they are unit-tested directly.
 *
 * - A redirect can only start on a public content address the proxy serves
 *   (src/proxy.ts matcher): /store/…, /category/…, /deal/…, /blog/…, /author/….
 *   A listing page itself (/blog/) cannot be redirected.
 * - Targets and canonical paths are paths on this site (never another
 *   domain), never the admin area, account pages or the API.
 */
export const REDIRECT_PREFIXES = ["/store/", "/category/", "/deal/", "/blog/", "/author/"] as const;
const PRIVATE_PREFIXES = ["/admin/", "/api/", "/account/", "/dev/", "/media/", "/_next/"];
export const REDIRECT_PATH_MAX = 300;

/** Adds the trailing slash the site uses (trailingSlash: true). */
export function normalizePath(raw: string): string {
  const p = raw.trim();
  if (!p) return p;
  return p.endsWith("/") ? p : `${p}/`;
}

/** Null when `path` is a valid target or canonical path; otherwise the reason. */
export function checkInternalTarget(path: string): string | null {
  if (!path.startsWith("/") || path.startsWith("//")) return "Use a path on this site that starts with /, such as /stores/. Other websites cannot be used.";
  if (path.length > REDIRECT_PATH_MAX || !INTERNAL_PATH_PATTERN.test(path)) return "Use only letters, numbers, hyphens and slashes, without ? or #.";
  if (!path.endsWith("/")) return "End the path with /.";
  if (PRIVATE_PREFIXES.some((p) => path.startsWith(p)) || path === "/admin/") return "That part of the site is private.";
  return null;
}

/** Null when `path` can be redirected from; otherwise the reason. */
export function checkRedirectSource(path: string): string | null {
  const basic = checkInternalTarget(path);
  if (basic) return basic;
  const prefix = REDIRECT_PREFIXES.find((p) => path.startsWith(p));
  if (!prefix) return `Redirects can start only on store, category, deal, article or author addresses (${REDIRECT_PREFIXES.join(", ")}).`;
  if (path === prefix) return "A listing page cannot be redirected.";
  return null;
}

/** The record type and slug behind a source path, to check that it is not a live page. */
export function sourceRecord(path: string): { kind: "store" | "category" | "deal" | "article" | "author"; slug: string; parentSlug?: string } | null {
  const m = /^\/(store|category|deal|blog|author)\/([a-z0-9-]+)\/(?:([a-z0-9-]+)\/)?$/.exec(path);
  if (!m) return null;
  const [, seg, a, b] = m;
  if (seg === "category") return b ? { kind: "category", slug: b, parentSlug: a } : { kind: "category", slug: a! };
  if (b) return seg === "store" && b === "reviews" ? { kind: "store", slug: a! } : null;
  return { kind: seg === "blog" ? "article" : (seg as "store" | "deal" | "author"), slug: a! };
}
