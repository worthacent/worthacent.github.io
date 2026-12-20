import "server-only";
import type { Db } from "mongodb";
import { unstable_rethrow } from "next/navigation";
import { listPublishedStoresByBucket, searchPublishedStores } from "@/features/stores/repository";
import { listPublishedCategoryTree, type CategoryTreeNode } from "@/features/categories/repository";
import { DIRECTORY_LETTERS } from "@/config/navigation";
import { checkIpRateLimit } from "@/lib/security/request-rate-limit";
import { safeErrorMessage } from "@/lib/errors";
import { SEARCH_QUERY_MAX } from "@/features/search/match";

/** What the header receives about a store: public fields only. */
export type StoreSuggestion = { name: string; slug: string; domain: string | null };

const NO_STORE = { "Cache-Control": "no-store" };
export { SEARCH_QUERY_MAX };

function rateLimited(retryAt: Date) {
  const seconds = Math.max(1, Math.ceil((retryAt.getTime() - Date.now()) / 1000));
  return Response.json({ error: "Too many requests" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(seconds) } });
}

export function serviceError(err: unknown) {
  // During `next build` Next prerenders GET handlers; reading request.headers throws a
  // prerender bail-out signal that must reach Next instead of being logged as a failure.
  unstable_rethrow(err);
  // Details go to the server log only (redacted); the client gets a generic message.
  console.error("[public-api]", safeErrorMessage(err));
  return Response.json({ error: "Service unavailable" }, { status: 503, headers: NO_STORE });
}

/** GET /api/search/stores/?q= : autocomplete (published stores, name/alias/domain incl. midword, D-065, max 8). */
export async function handleStoreSearch(db: Db, request: Request): Promise<Response> {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, SEARCH_QUERY_MAX);
  if (!q) return Response.json({ query: "", results: [] }, { headers: NO_STORE });
  try {
    const limit = await checkIpRateLimit(db, request, "search", 60, 60);
    if (!limit.allowed) return rateLimited(limit.retryAt);
    const stores = await searchPublishedStores(db, q, 8);
    const results: StoreSuggestion[] = stores.map((s) => ({ name: s.name, slug: s.slug, domain: s.domain ?? null }));
    return Response.json({ query: q, results }, { headers: NO_STORE });
  } catch (err) {
    return serviceError(err);
  }
}

/** GET /api/nav/stores/?letter= : Stores menu, one directory letter (published stores, max 60). */
export async function handleStoresByLetter(db: Db, request: Request): Promise<Response> {
  const letter = new URL(request.url).searchParams.get("letter") ?? "";
  if (!(DIRECTORY_LETTERS as readonly string[]).includes(letter)) {
    return Response.json({ error: "Invalid letter" }, { status: 400, headers: NO_STORE });
  }
  try {
    const limit = await checkIpRateLimit(db, request, "navletter", 60, 60);
    if (!limit.allowed) return rateLimited(limit.retryAt);
    const stores = await listPublishedStoresByBucket(db, letter, { limit: 60 });
    const results: StoreSuggestion[] = stores.map((s) => ({ name: s.name, slug: s.slug, domain: s.domain ?? null }));
    return Response.json({ letter, results }, { headers: NO_STORE });
  } catch (err) {
    return serviceError(err);
  }
}

/** GET /api/nav/categories/ : Categories menu (published top-level categories, published subcategories, D-058). */
export async function handleCategoryMenu(db: Db, request: Request): Promise<Response> {
  try {
    const limit = await checkIpRateLimit(db, request, "navcategories", 60, 60);
    if (!limit.allowed) return rateLimited(limit.retryAt);
    const results: CategoryTreeNode[] = await listPublishedCategoryTree(db, { limit: 24, childLimit: 4 });
    return Response.json({ results }, { headers: NO_STORE });
  } catch (err) {
    return serviceError(err);
  }
}
