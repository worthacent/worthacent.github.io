import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { loadActiveRedirects } from "@/features/redirects/repository";

/**
 * Serves the admin-managed 301 redirects (D-078): pages that moved after a
 * slug change or a store merge. Only public content paths are matched, and the
 * table is held in memory and reloaded at most once a minute, so a page view
 * costs no database query. If the table cannot be loaded the request simply
 * continues (the page or the not-found page answers as before).
 */
const TTL_MS = 60_000;

type Table = Map<string, { toPath: string; statusCode: 301 | 308 }>;
const state: { table: Table; loadedAt: number; loading?: Promise<void> } = { table: new Map(), loadedAt: 0 };

async function table(): Promise<Table> {
  if (Date.now() - state.loadedAt > TTL_MS) {
    state.loading ??= (async () => {
      try {
        state.table = await loadActiveRedirects(await getDb());
      } catch {
        // Keep the previous table; try again after the TTL.
      } finally {
        state.loadedAt = Date.now();
        state.loading = undefined;
      }
    })();
    await state.loading;
  }
  return state.table;
}

export async function proxy(request: NextRequest) {
  if (request.method !== "GET" && request.method !== "HEAD") return NextResponse.next();
  const path = request.nextUrl.pathname.endsWith("/") ? request.nextUrl.pathname : `${request.nextUrl.pathname}/`;
  let hit;
  try {
    hit = (await table()).get(path);
  } catch {
    return NextResponse.next();
  }
  if (!hit) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = hit.toPath;
  return NextResponse.redirect(url, hit.statusCode);
}

export const config = {
  matcher: ["/store/:path*", "/category/:path*", "/deal/:path*", "/blog/:path*", "/author/:path*"],
};
