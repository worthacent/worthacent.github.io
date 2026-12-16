/**
 * Store search matching (Phase 5, D-065). Pure and client-safe, so the ranking
 * rules are unit-tested without a database.
 *
 * A store matches when one of its search keys (normalized name, space-free
 * name, aliases, domain, domain label; see buildStoreSearchKeys) starts with
 * the query, or contains it entirely BEFORE the key's first ".". The dot rule
 * keeps a query such as "com", ".com" or "net" from matching every store by its
 * top-level domain, while "nike.com" and "nike.co" still match by prefix.
 *
 * Ranking, best first: exact key, prefix of a key, prefix of a word inside a
 * key, then any other position ("midword", e.g. "dida" finds Adidas).
 * One-character queries match prefixes only, so "a" does not return every
 * store that contains an "a".
 */
import { escapeRegex, normalizeSearchText } from "@/lib/text";

export type StoreMatchKind = "exact" | "prefix" | "word" | "contains";
export const MATCH_ORDER: Record<StoreMatchKind, number> = { exact: 0, prefix: 1, word: 2, contains: 3 };

/** Longest query that is searched; longer input is cut (also the input's maxLength). */
export const SEARCH_QUERY_MAX = 64;
/** Queries shorter than this match key prefixes only. */
export const MIDWORD_MIN_LENGTH = 2;

export type SearchTerms = {
  /** Normalized query ("Levi's " -> "levi's"). */
  q: string;
  /** Query without spaces or punctuation ("levi's" -> "levis"); may equal q or be empty. */
  compact: string;
};

/** Normalizes user input into the forms that are compared with search keys. Empty when nothing searchable is left. */
export function searchTerms(raw: string): SearchTerms | null {
  const q = normalizeSearchText(raw.slice(0, SEARCH_QUERY_MAX * 2)).slice(0, SEARCH_QUERY_MAX).trim();
  if (!q) return null;
  const compact = q.replace(/[^a-z0-9]/g, "");
  return { q, compact };
}

function terms(t: SearchTerms): string[] {
  return [...new Set([t.q, t.compact].filter(Boolean))];
}

/**
 * The database filter value for `searchKeys` (recall only; ranking happens in
 * classifyStoreMatch). Every user character is regex-escaped, so the query
 * cannot inject regex syntax. Anchored at the start of the key, so MongoDB
 * still answers it from the `search_prefix` index keys.
 */
export function storeKeyRegex(t: SearchTerms): string {
  const list = terms(t).map(escapeRegex);
  const alternatives = list.join("|");
  if (t.q.length >= MIDWORD_MIN_LENGTH) return `^[^.]*(?:${alternatives})`;
  // A plain anchored literal gives MongoDB tight index bounds (no group).
  return list.length === 1 ? `^${list[0]}` : `^(?:${alternatives})`;
}

const WORD_SEPARATOR = /[\s\-&'’+/_.,:;!]/;

function classifyKey(key: string, term: string, midword: boolean): StoreMatchKind | null {
  if (key === term) return "exact";
  let best: StoreMatchKind | null = null;
  let from = 0;
  for (;;) {
    const at = key.indexOf(term, from);
    if (at < 0) return best;
    if (at === 0) return "prefix";
    // A match that does not start the key must end before the key's first dot,
    // so ".com", "com" or "co.uk" never match stores by their top-level domain.
    if (key.slice(0, at + term.length).includes(".")) return best;
    if (WORD_SEPARATOR.test(key.charAt(at - 1))) best = "word";
    else if (midword && best === null) best = "contains";
    from = at + 1;
  }
}

/** How well a store's search keys match the query, or null when they do not. */
export function classifyStoreMatch(keys: readonly string[], t: SearchTerms): StoreMatchKind | null {
  const midword = t.q.length >= MIDWORD_MIN_LENGTH;
  let best: StoreMatchKind | null = null;
  for (const key of keys) {
    for (const term of terms(t)) {
      const kind = classifyKey(key, term, midword);
      if (kind && (best === null || MATCH_ORDER[kind] < MATCH_ORDER[best])) best = kind;
      if (best === "exact") return best;
    }
  }
  return best;
}

/**
 * Orders matched stores: match quality, then stores with more active coupons,
 * then name. Stable and deterministic for pagination.
 */
export function rankStoreMatches<T extends { name: string; searchKeys: readonly string[]; activeCoupons: number }>(
  rows: readonly T[],
  t: SearchTerms,
): (T & { match: StoreMatchKind })[] {
  return rows
    .flatMap((r) => {
      const match = classifyStoreMatch(r.searchKeys, t);
      return match ? [{ ...r, match }] : [];
    })
    .sort(
      (a, b) =>
        MATCH_ORDER[a.match] - MATCH_ORDER[b.match] ||
        b.activeCoupons - a.activeCoupons ||
        a.name.localeCompare(b.name, "en", { sensitivity: "base" }) ||
        a.name.localeCompare(b.name),
    );
}

/** Case-insensitive, escaped "contains" pattern for category names (small collection). */
export function categoryNameRegex(t: SearchTerms): string {
  return escapeRegex(t.q);
}
