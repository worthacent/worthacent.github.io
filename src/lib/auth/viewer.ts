import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { getAuth } from "./auth";
import { accountSchemaReady } from "./readiness";
import { can, requiresTwoFactor, type Permission } from "./permissions";
import { hasRole, isRole, type Role } from "./roles";

/**
 * Data Access Layer for the signed-in user (Next.js authentication guide).
 * Every protected page, Server Action and route handler calls one of these;
 * hiding a link is never the protection (§20).
 */
export type Viewer = {
  userId: string;
  sessionId: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: Role;
  twoFactorEnabled: boolean;
  createdAt: Date;
};

async function loadViewer(h: Headers): Promise<Viewer | null> {
  // No session cookie: no database read at all.
  const cookie = h.get("cookie") ?? "";
  if (!/(?:^|;\s*)(?:__Secure-)?wac\.session_token=/.test(cookie)) return null;
  const db = await getDb();
  if (!(await accountSchemaReady(db))) return null;
  const auth = await getAuth();
  const result = await auth.api.getSession({ headers: h });
  if (!result) return null;
  // Defence in depth (D-079): a suspended account is treated as signed out.
  if ((result.user as { status?: unknown }).status === "suspended") return null;
  const role = (result.user as { role?: unknown }).role;
  return {
    userId: result.user.id,
    sessionId: result.session.id,
    name: result.user.name,
    email: result.user.email,
    emailVerified: result.user.emailVerified,
    role: isRole(role) ? role : "user",
    twoFactorEnabled: (result.user as { twoFactorEnabled?: unknown }).twoFactorEnabled === true,
    createdAt: result.user.createdAt,
  };
}

/** The signed-in user for this request, or null. One database read per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  // The cookie header is rebuilt from cookies(), which reflects cookies a
  // Server Action changed in this request. When two-factor setup replaces the
  // session, the page re-rendered after the action must see the new session,
  // not the deleted one still named in the raw request header.
  const h = new Headers(await headers());
  const jar = (await cookies()).toString();
  if (jar) h.set("cookie", jar);
  else h.delete("cookie");
  return loadViewer(h);
});

/** For route handlers that receive a Request. */
export function getViewerFromHeaders(h: Headers): Promise<Viewer | null> {
  return loadViewer(h);
}

/** Pages: signed in, or sent to /login/ with a safe return path. */
export async function requireViewer(nextPath: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/login/?next=${encodeURIComponent(nextPath)}`);
  return viewer;
}

/**
 * Pages: any staff role. Anyone else, signed in or not, gets the
 * not-found page, so the staff area is not advertised (no sign-in redirect).
 * Staff sign in at /login/?next=/admin/.
 */
export async function requireStaff(minimum: Role = "moderator"): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer || !hasRole(viewer.role, minimum)) {
    notFound();
  }
  return viewer;
}

export const ADMIN_SECURITY_PATH = "/admin/security/";

/** True when this staff account must finish two-factor setup before using the admin area. */
export function mustSetUpTwoFactor(viewer: Viewer): boolean {
  return requiresTwoFactor(viewer.role) && !viewer.twoFactorEnabled;
}

/**
 * Admin pages (D-074). Order of checks:
 * 1. not signed in, or not staff → not-found page (the area is not advertised)
 * 2. administrator or super administrator without 2FA → the security page,
 *    which is the only admin page they can use until 2FA is on
 * 3. missing permission → not-found page
 */
export async function requireAdmin(permission: Permission): Promise<Viewer> {
  const viewer = await requireStaff();
  if (permission !== "security.self" && mustSetUpTwoFactor(viewer)) redirect(ADMIN_SECURITY_PATH);
  if (!can(viewer.role, permission)) notFound();
  return viewer;
}
