import "server-only";
import { getDb } from "@/lib/db/client";
import { redactForLog } from "@/lib/auth/log";
import { readMediaFile } from "./repository";
import { getMediaStorage } from "./storage";

/**
 * Serves one stored media file (D-080). Only `full.webp` and `thumb.webp`
 * exist. The bytes were re-encoded by us, so they are always a WebP image; the
 * headers stop browsers from treating them as anything else.
 */
export async function serveMediaFile(
  request: Request,
  params: { publicId: string; file: string },
  opts: { publishedOnly: boolean; cacheControl: string },
): Promise<Response> {
  const variant = params.file === "full.webp" ? "full" : params.file === "thumb.webp" ? "thumb" : null;
  if (!variant || !/^[0-9A-Za-z]{12}$/.test(params.publicId)) return notFoundResponse();
  try {
    const db = await getDb();
    const found = await readMediaFile(db, getMediaStorage(db), params.publicId, variant, { publishedOnly: opts.publishedOnly });
    if (!found) return notFoundResponse();
    const etag = `"${found.doc.contentHash.slice(0, 32)}-${variant}"`;
    const headers = {
      "Content-Type": "image/webp",
      "Cache-Control": opts.cacheControl,
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-site",
      "Content-Disposition": `inline; filename="${params.publicId}-${variant}.webp"`,
    };
    if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
    return new Response(new Uint8Array(found.data), { status: 200, headers: { ...headers, "Content-Length": String(found.data.length) } });
  } catch (err) {
    console.error("[media]", redactForLog(err instanceof Error ? `${err.name}: ${err.message}` : "error"));
    return new Response("Service unavailable", { status: 503, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
  }
}

function notFoundResponse(): Response {
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" } });
}
