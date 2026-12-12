/** Text normalization shared by slugs, search keys and duplicate detection. */

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_MAX_LENGTH = 100;

function stripDiacritics(value: string): string {
  return value.normalize("NFKD").replace(/[̀-ͯ]/g, "");
}

/** "Café & Co. " -> "cafe-co" */
export function slugify(value: string): string {
  return stripDiacritics(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, "");
}

export function isValidSlug(value: string): boolean {
  return value.length <= SLUG_MAX_LENGTH && SLUG_PATTERN.test(value);
}

/** Lowercase, diacritics removed, whitespace collapsed. Used for search keys. */
export function normalizeSearchText(value: string): string {
  return stripDiacritics(value).toLowerCase().replace(/\s+/g, " ").trim();
}

/** Escapes a string for literal use inside a RegExp (prevents regex injection). */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Normalizes a coupon code for duplicate detection: trimmed, uppercase, inner whitespace removed. */
export function normalizeCouponCode(code: string): string {
  return code.trim().replace(/\s+/g, "").toUpperCase();
}

/** Bare host without "www.", e.g. "https://www.Nike.com/x" -> "nike.com". Returns undefined if invalid. */
export function normalizeDomain(input: string): string | undefined {
  try {
    const url = new URL(input.includes("://") ? input : `https://${input}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    return host.includes(".") ? host : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Keys used by indexed prefix search: the normalized name, its space-free variant,
 * aliases, the domain and the domain without its TLD ("nike.com" -> "nike").
 */
export function buildStoreSearchKeys(name: string, aliases: string[] = [], domain?: string): string[] {
  const keys = new Set<string>();
  for (const raw of [name, ...aliases]) {
    const n = normalizeSearchText(raw);
    if (n) {
      keys.add(n);
      keys.add(n.replace(/[^a-z0-9]/g, ""));
    }
  }
  if (domain) {
    keys.add(domain);
    const label = domain.split(".")[0];
    if (label) keys.add(label);
  }
  keys.delete("");
  return [...keys];
}

/** A–Z directory bucket: "a".."z", or "0-9" for anything else. */
export function directoryBucket(name: string): string {
  const first = normalizeSearchText(name).charAt(0);
  return /[a-z]/.test(first) ? first : "0-9";
}
