import { handleOutboundRoute } from "@/features/outbound/route-helpers";
import { resolveDealOutbound } from "@/features/outbound/service";

/** Get Deal for a deal record: /out/d/{dealId}/. Destinations come only from stored records (D-009, D-063). */
type Context = { params: Promise<{ dealId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { dealId } = await params;
  return handleOutboundRoute(request, (db) => resolveDealOutbound(db, dealId));
}

export async function HEAD(request: Request, { params }: Context) {
  const { dealId } = await params;
  return handleOutboundRoute(request, (db) => resolveDealOutbound(db, dealId));
}
