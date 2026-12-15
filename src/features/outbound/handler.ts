import "server-only";
import type { Db } from "mongodb";
import { readAnonymousSessionId } from "@/lib/security/anonymous-session";
import { checkIpRateLimit } from "@/lib/security/request-rate-limit";
import { safeErrorMessage } from "@/lib/errors";
import { isCountableClick, recordOutboundClick, type OutboundResolution } from "./service";

/** Per-client cap on RECORDED clicks (the redirect itself is never blocked). Technical default. */
export const OUTBOUND_CLICK_LIMIT = { limit: 60, windowSeconds: 60 } as const;

const NO_INDEX = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } as const;

function page(status: number, title: string, body: string): Response {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} | WorthACent</title></head><body style="font-family:system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1rem;line-height:1.5"><h1 style="font-size:1.5rem">${title}</h1><p>${body}</p><p><a href="/">Go to the WorthACent homepage</a></p></body></html>`;
  return new Response(html, { status, headers: { ...NO_INDEX, "Content-Type": "text/html; charset=utf-8" } });
}

/**
 * Turns a resolved outbound target into the redirect response.
 * - Found: 302 to the stored destination. The click is recorded afterwards
 *   (`schedule`, Next's after() in production) only for a countable GET within
 *   the per-client limit; a recording failure never affects the visitor.
 * - Offer gone but its store is published: 302 to the store page.
 * - Unknown: a small 404 page.
 */
export async function outboundResponse(
  db: Db,
  request: Request,
  resolve: (db: Db) => Promise<OutboundResolution>,
  schedule: (task: () => Promise<void>) => void,
  now = new Date(),
): Promise<Response> {
  let resolution: OutboundResolution;
  try {
    resolution = await resolve(db);
  } catch (err) {
    console.error("[out]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    return page(503, "Temporarily unavailable", "We could not open this offer right now. Please try again in a moment.");
  }
  if (!resolution.ok) {
    if (resolution.storeSlug) {
      return new Response(null, { status: 302, headers: { ...NO_INDEX, Location: `/store/${resolution.storeSlug}/` } });
    }
    return page(404, "Offer not available", "This offer has ended or does not exist.");
  }

  const { target } = resolution;
  if (request.method === "GET" && isCountableClick(request.headers)) {
    const sessionId = readAnonymousSessionId(request.headers.get("cookie"));
    schedule(async () => {
      try {
        const limit = await checkIpRateLimit(db, request, "out", OUTBOUND_CLICK_LIMIT.limit, OUTBOUND_CLICK_LIMIT.windowSeconds, now);
        if (limit.allowed) await recordOutboundClick(db, target, sessionId, now);
      } catch (err) {
        console.error("[out:click]", safeErrorMessage(err, [process.env.MONGODB_URI]));
      }
    });
  }
  return new Response(null, { status: 302, headers: { ...NO_INDEX, Location: target.url } });
}
