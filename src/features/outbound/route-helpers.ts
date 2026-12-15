import "server-only";
import { after } from "next/server";
import type { Db } from "mongodb";
import { getDb } from "@/lib/db/client";
import { safeErrorMessage } from "@/lib/errors";
import { outboundResponse } from "./handler";
import type { OutboundResolution } from "./service";

/** Shared body of the three /out/ Route Handlers. HEAD redirects the same way but never records a click. */
export async function handleOutboundRoute(request: Request, resolve: (db: Db) => Promise<OutboundResolution>): Promise<Response> {
  let db: Db;
  try {
    db = await getDb();
  } catch (err) {
    console.error("[out]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    return new Response("Temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  }
  return outboundResponse(db, request, resolve, (task) => after(task));
}
