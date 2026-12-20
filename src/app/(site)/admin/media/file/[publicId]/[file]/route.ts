import { can } from "@/lib/auth/permissions";
import { getViewerFromHeaders, mustSetUpTwoFactor } from "@/lib/auth/viewer";
import { serveMediaFile } from "@/features/media/serve";

/**
 * Staff preview of media files in any status (D-080), for signed-in staff with
 * `content.manage` (editors and administrators). Everyone else gets 404, as for
 * every admin page. Never cached.
 */
export async function GET(request: Request, ctx: { params: Promise<{ publicId: string; file: string }> }) {
  const viewer = await getViewerFromHeaders(request.headers);
  if (!viewer || !can(viewer.role, "content.manage") || mustSetUpTwoFactor(viewer)) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store", "Content-Type": "text/plain; charset=utf-8" } });
  }
  return serveMediaFile(request, await ctx.params, { publishedOnly: false, cacheControl: "private, no-store" });
}
