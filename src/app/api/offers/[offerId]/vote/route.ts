import { getDb } from "@/lib/db/client";
import { safeErrorMessage } from "@/lib/errors";
import { handleCouponVote } from "@/features/verification/vote-api";

/** "Did this code work?" feedback from the reveal modal. See handleCouponVote(). */
export async function POST(request: Request, { params }: { params: Promise<{ offerId: string }> }) {
  const { offerId } = await params;
  try {
    return await handleCouponVote(await getDb(), request, offerId);
  } catch (err) {
    console.error("[vote]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
