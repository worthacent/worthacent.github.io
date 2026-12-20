import "server-only";
import { ObjectId, type Db } from "mongodb";
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { checkLimits, isAllowedOrigin, retryMessage, type LimitScope } from "@/lib/auth/guards";
import { can, type Permission } from "@/lib/auth/permissions";
import { accountSchemaReady } from "@/lib/auth/readiness";
import { getViewer, mustSetUpTwoFactor, type Viewer } from "@/lib/auth/viewer";
import { redactForLog } from "@/lib/auth/log";
import type { FormState } from "@/features/accounts/form-state";
import { appendAuditLog } from "./audit-repository";

/**
 * The guard every admin Server Action runs first (PHASE_8_PLAN §3, D-074).
 * Order: Origin → account schema → signed in → staff permission (from the one
 * permission table) → 2FA requirement → rate limit. Input validation, the
 * change, the audit entry and cache-tag updates follow in the action itself.
 * Every refusal is the same generic message, so the area is not described to
 * someone who may not use it.
 */
export const ADMIN_BLOCKED: FormState = { status: "error", message: "This request was blocked. Reload the page and try again." };
export const ADMIN_DENIED: FormState = { status: "error", message: "You do not have permission to do that." };
export const ADMIN_FAILED: FormState = { status: "error", message: "Something went wrong. Please try again." };

export type AdminContext = { viewer: Viewer; db: Db; h: Headers };

export async function adminGuard(
  permission: Permission,
  scope: LimitScope = "admin",
): Promise<{ ok: true; ctx: AdminContext } | { ok: false; error: FormState }> {
  const h = await headers();
  if (!isAllowedOrigin(h)) return { ok: false, error: ADMIN_BLOCKED };
  const db = await getDb();
  if (!(await accountSchemaReady(db))) return { ok: false, error: ADMIN_DENIED };
  const viewer = await getViewer();
  if (!viewer || !can(viewer.role, permission)) return { ok: false, error: ADMIN_DENIED };
  if (permission !== "security.self" && mustSetUpTwoFactor(viewer)) {
    return { ok: false, error: { status: "error", message: "Set up two-factor authentication before using the admin area." } };
  }
  const limit = await checkLimits(db, h, scope, { userId: viewer.userId });
  if (!limit.allowed) return { ok: false, error: { status: "error", message: retryMessage(limit.retryAt) } };
  return { ok: true, ctx: { viewer, db, h } };
}

/**
 * Wraps an admin mutation: the guard, then `run`. Unexpected errors are logged
 * without their details reaching the browser.
 */
export function adminAction<S extends FormState>(
  options: { permission: Permission; scope?: LimitScope; name: string },
  run: (ctx: AdminContext, fd: FormData) => Promise<S | FormState>,
): (prev: S | FormState, fd: FormData) => Promise<S | FormState> {
  return async (_prev, fd) => {
    const guard = await adminGuard(options.permission, options.scope);
    if (!guard.ok) return guard.error;
    try {
      return await run(guard.ctx, fd);
    } catch (err) {
      // Next.js control flow (redirect, notFound) must pass through.
      unstable_rethrow(err);
      logAdminFailure(options.name, err);
      return ADMIN_FAILED;
    }
  };
}

export function logAdminFailure(where: string, err: unknown): void {
  console.error(`[admin] ${where}: ${redactForLog(err instanceof Error ? `${err.name}: ${err.message}` : "error")}`);
}

/**
 * Audit entry for a staff action. `before` and `after` hold only the fields
 * that changed; callers never pass passwords, tokens, secrets or recovery codes.
 */
export async function auditStaffAction(
  ctx: Pick<AdminContext, "db" | "viewer">,
  entry: { action: string; entity: string; entityId: string; before?: Record<string, unknown>; after?: Record<string, unknown> },
  now = new Date(),
): Promise<void> {
  await appendAuditLog(ctx.db, { actorId: new ObjectId(ctx.viewer.userId), ...entry }, now);
}

/**
 * Fresh confirmation for sensitive actions (PHASE_8_PLAN §3): the staff
 * member's password, checked by Better Auth for the current session. The
 * password is never logged or echoed back.
 */
export async function confirmPassword(ctx: AdminContext, fd: FormData): Promise<string | null> {
  const password = String(fd.get("password") ?? "");
  if (!password) return "Enter your password to confirm.";
  try {
    const { getAuth } = await import("@/lib/auth/auth");
    await (await getAuth()).api.verifyPassword({ body: { password }, headers: ctx.h });
    return null;
  } catch {
    return "Your password is incorrect.";
  }
}
