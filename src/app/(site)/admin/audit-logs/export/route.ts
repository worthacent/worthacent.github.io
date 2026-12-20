import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db/client";
import { can } from "@/lib/auth/permissions";
import { checkLimits } from "@/lib/auth/guards";
import { accountSchemaReady } from "@/lib/auth/readiness";
import { redactForLog } from "@/lib/auth/log";
import { getViewerFromHeaders, mustSetUpTwoFactor } from "@/lib/auth/viewer";
import { appendAuditLog } from "@/features/admin/audit-repository";
import { auditCsv, auditFilter, parseAuditFilters } from "@/features/admin/audit/queries";

/**
 * Audit-log CSV (Phase 8E, D-081): administrators and super administrators
 * (`audit.view_all`) only; everyone else gets 404, as for every admin page.
 * Downloads are themselves audited and rate limited.
 */
const text = (status: number, body: string, extra: Record<string, string> = {}) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", ...extra } });

export async function GET(request: Request) {
  const db = await getDb();
  if (!(await accountSchemaReady(db))) return text(404, "Not found");
  const viewer = await getViewerFromHeaders(request.headers);
  if (!viewer || !can(viewer.role, "audit.view_all") || mustSetUpTwoFactor(viewer)) return text(404, "Not found");
  const limit = await checkLimits(db, request.headers, "admin", { userId: viewer.userId });
  if (!limit.allowed) return text(429, "Too many requests. Try again later.", { "Retry-After": String(Math.max(1, Math.ceil((limit.retryAt.getTime() - Date.now()) / 1000))) });
  try {
    const now = new Date();
    const f = parseAuditFilters(Object.fromEntries(new URL(request.url).searchParams));
    const out = await auditCsv(db, auditFilter(f, null));
    await appendAuditLog(db, { actorId: new ObjectId(viewer.userId), action: "audit.export", entity: "audit_log", entityId: "csv", after: { rows: out.rows, truncated: out.truncated } }, now);
    return new Response(out.text, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="worthacent-audit-log-${now.toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch (err) {
    console.error(`[admin] audit export: ${redactForLog(err instanceof Error ? `${err.name}: ${err.message}` : "error")}`);
    return text(503, "The export is not available right now.");
  }
}
