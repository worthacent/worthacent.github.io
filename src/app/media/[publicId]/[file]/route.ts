import { serveMediaFile } from "@/features/media/serve";

/**
 * Public media files (D-080): only PUBLISHED media library items. Drafts,
 * archived and deleted items answer 404, so unpublished images are never public.
 */
export async function GET(request: Request, ctx: { params: Promise<{ publicId: string; file: string }> }) {
  return serveMediaFile(request, await ctx.params, { publishedOnly: true, cacheControl: "public, max-age=86400" });
}
