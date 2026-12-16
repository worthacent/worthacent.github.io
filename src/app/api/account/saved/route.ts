import { unstable_rethrow } from "next/navigation";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db/client";
import { getViewerFromHeaders } from "@/lib/auth/viewer";
import { safeErrorMessage } from "@/lib/errors";
import { isValidSavedRef, savedState, type SavedRef } from "@/features/saved/repository";

const PRIVATE = { "Cache-Control": "private, no-store", Vary: "Cookie" };

/**
 * GET /api/account/saved/?items=store:slug,coupon:OFFERID,deal:PUBLICID
 * Which of these items the signed-in user saved (at most 100 per request).
 * Guests get { signedIn: false } and no database read beyond the cookie check.
 */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("items") ?? "";
  if (raw.length > 3000) return Response.json({ error: "Too many items" }, { status: 400, headers: PRIVATE });
  const refs: SavedRef[] = [];
  for (const part of raw.split(",").slice(0, 100)) {
    const [kind, id] = part.split(":");
    const ref = { kind, id };
    if (isValidSavedRef(ref)) refs.push(ref);
  }
  try {
    const viewer = await getViewerFromHeaders(request.headers);
    if (!viewer) return Response.json({ signedIn: false, saved: [] }, { headers: PRIVATE });
    const saved = refs.length ? await savedState(await getDb(), new ObjectId(viewer.userId), refs) : [];
    return Response.json({ signedIn: true, verified: viewer.emailVerified, saved }, { headers: PRIVATE });
  } catch (err) {
    unstable_rethrow(err); // let Next.js control-flow signals (prerender bail-out) through
    console.error("[account-saved]", safeErrorMessage(err));
    return Response.json({ error: "Service unavailable" }, { status: 503, headers: PRIVATE });
  }
}
