import { handleOutboundRoute } from "@/features/outbound/route-helpers";
import { resolveCouponOutbound } from "@/features/outbound/service";

/** Show Code (two-tab flow, original tab) and code-less Get Deal for an offer: /out/c/{offerId}/. Destinations come only from stored records (D-009, D-063). */
type Context = { params: Promise<{ offerId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { offerId } = await params;
  return handleOutboundRoute(request, (db) => resolveCouponOutbound(db, offerId));
}

export async function HEAD(request: Request, { params }: Context) {
  const { offerId } = await params;
  return handleOutboundRoute(request, (db) => resolveCouponOutbound(db, offerId));
}
