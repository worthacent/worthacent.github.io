import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db/client";
import { can } from "@/lib/auth/permissions";
import { checkLimits } from "@/lib/auth/guards";
import { accountSchemaReady } from "@/lib/auth/readiness";
import { redactForLog } from "@/lib/auth/log";
import { getViewerFromHeaders, mustSetUpTwoFactor } from "@/lib/auth/viewer";
import { appendAuditLog } from "@/features/admin/audit-repository";
import { EXPORT_ENTITIES, exportCsv, type ExportEntity } from "@/features/admin/export/csv";

/**
 * Catalog CSV download (Phase 8D, D-080): /admin/export/{stores|categories|coupons|deals}.csv.
 * Staff with `import.dry_run` (editors and administrators) only; everyone else
 * gets 404, as for every admin page. Each download is audited and rate limited.
 */
const text = (status: number, body: string, extra: Record<string, string> = {}) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", ...extra } });

export async function GET(request: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const entity = /^([a-z]+)\.csv$/.exec(file)?.[1];
  if (!entity || !(EXPORT_ENTITIES as readonly string[]).includes(entity)) return text(404, "Not found");
  const db = await getDb();
  if (!(await accountSchemaReady(db))) return text(404, "Not found");
  const viewer = await getViewerFromHeaders(request.headers);
  if (!viewer || !can(viewer.role, "import.dry_run") || mustSetUpTwoFactor(viewer)) return text(404, "Not found");
  const limit = await checkLimits(db, request.headers, "admin", { userId: viewer.userId });
  if (!limit.allowed) return text(429, "Too many requests. Try again later.", { "Retry-After": String(Math.max(1, Math.ceil((limit.retryAt.getTime() - Date.now()) / 1000))) });
  try {
    const now = new Date();
    const out = await exportCsv(db, entity as ExportEntity);
    await appendAuditLog(db, { actorId: new ObjectId(viewer.userId), action: "export.download", entity: "export", entityId: entity, after: { rows: out.rows, truncated: out.truncated } }, now);
    const day = now.toISOString().slice(0, 10);
    return new Response(out.text, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="worthacent-${entity}-${day}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch (err) {
    console.error(`[admin] export: ${redactForLog(err instanceof Error ? `${err.name}: ${err.message}` : "error")}`);
    return text(503, "The export is not available right now.");
  }
}
