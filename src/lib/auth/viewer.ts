import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { getAuth } from "./auth";
import { accountSchemaReady } from "./readiness";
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
  const role = (result.user as { role?: unknown }).role;
  return {
    userId: result.user.id,
    sessionId: result.session.id,
    name: result.user.name,
    email: result.user.email,
    emailVerified: result.user.emailVerified,
    role: isRole(role) ? role : "user",
    createdAt: result.user.createdAt,
  };
}

/** The signed-in user for this request, or null. One database read per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => loadViewer(await headers()));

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
 * Pages: moderator or administrator. Anyone else, signed in or not, gets the
 * not-found page, so the staff area is not advertised (no sign-in redirect).
 * Staff sign in at /login/?next=/admin/moderation/.
 */
export async function requireStaff(minimum: Role = "moderator"): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer || !hasRole(viewer.role, minimum)) {
    notFound();
  }
  return viewer;
}
