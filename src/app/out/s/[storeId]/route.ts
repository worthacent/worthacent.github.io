import { handleOutboundRoute } from "@/features/outbound/route-helpers";
import { resolveStoreOutbound } from "@/features/outbound/service";

/** Visit Store / Shop at {Store}: /out/s/{storePublicId}/. Destinations come only from stored records (D-009, D-063). */
type Context = { params: Promise<{ storeId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { storeId } = await params;
  return handleOutboundRoute(request, (db) => resolveStoreOutbound(db, storeId));
}

export async function HEAD(request: Request, { params }: Context) {
  const { storeId } = await params;
  return handleOutboundRoute(request, (db) => resolveStoreOutbound(db, storeId));
}
