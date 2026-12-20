"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/features/accounts/form-state";
import { ADMIN_DENIED, adminAction, confirmPassword, type AdminContext } from "@/features/admin/guard";
import { userStatusSchemaReady } from "@/lib/auth/readiness";
import { isRole } from "@/lib/auth/roles";
import { SUSPENSION_REASON_MAX } from "@/features/users/model";
import { changeUserRole, reinstateUser, revokeUserSessions, suspendUser, type ManageRefusal } from "./repository";

/**
 * Users and staff Server Actions (Phase 8C, D-079). The guard checks the
 * permission from the §2 table; the repository then checks the target (rank,
 * self, last super administrator) against the database, so a direct POST with
 * another account's id is refused the same way as the browser form.
 */

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
const actorOf = (ctx: AdminContext) => ({ userId: ctx.viewer.userId, role: ctx.viewer.role });

function refusal(reason: ManageRefusal | string): FormState {
  switch (reason) {
    case "self":
      return { status: "error", message: "You cannot change your own account here. Use Security for your own sessions." };
    case "not_permitted":
      return ADMIN_DENIED;
    case "already":
    case "conflict":
      return { status: "error", message: "This account changed while you were looking at it. Reload the page." };
    case "last_super_admin":
      return { status: "error", message: "This is the last super administrator, so the role cannot change." };
    case "last_administrator":
      return { status: "error", message: "This is the last account with administrator rights, so it keeps them." };
    case "unverified":
      return { status: "error", message: "Staff accounts need a confirmed email address. Ask the person to confirm it first." };
    case "suspended":
      return { status: "error", message: "Reinstate the account before giving it a staff role." };
    case "no_change":
      return { status: "error", fieldErrors: { role: "Choose a different role." } };
    case "unknown_role":
      return { status: "error", fieldErrors: { role: "Choose a role from the list." } };
    default:
      return { status: "error", message: "This account was not found." };
  }
}

const NOT_READY: FormState = { status: "error", message: "Suspension is not available until the Phase 8C database update has been applied (npm run db:init, after owner approval)." };

const suspend = adminAction({ permission: "users.manage", name: "user.suspend" }, async (ctx, fd): Promise<FormState> => {
  if (!(await userStatusSchemaReady(ctx.db))) return NOT_READY;
  const id = str(fd, "id");
  const reason = str(fd, "reason").trim().replace(/\s+/g, " ");
  if (reason.length < 10 || reason.length > SUSPENSION_REASON_MAX) {
    return { status: "error", fieldErrors: { reason: `Write the reason for the record (10 to ${SUSPENSION_REASON_MAX} characters).` }, values: { reason } };
  }
  const r = await suspendUser(ctx.db, actorOf(ctx), id, reason);
  if (!r.ok) return { ...refusal(r.reason), values: { reason } };
  redirect(`/admin/users/${id}/?saved=suspended`);
});

const reinstate = adminAction({ permission: "users.manage", name: "user.reinstate" }, async (ctx, fd): Promise<FormState> => {
  if (!(await userStatusSchemaReady(ctx.db))) return NOT_READY;
  const id = str(fd, "id");
  const r = await reinstateUser(ctx.db, actorOf(ctx), id);
  if (!r.ok) return refusal(r.reason);
  redirect(`/admin/users/${id}/?saved=reinstated`);
});

const revoke = adminAction({ permission: "users.manage", name: "user.sessions_revoke" }, async (ctx, fd): Promise<FormState> => {
  const id = str(fd, "id");
  const r = await revokeUserSessions(ctx.db, actorOf(ctx), id);
  if (!r.ok) return refusal(r.reason);
  redirect(`/admin/users/${id}/?saved=signed_out`);
});

/** Role changes need the password again (PHASE_8_PLAN §3) and use the stricter rate limit. */
const changeRole = adminAction({ permission: "roles.assign_staff", scope: "admin-sensitive", name: "user.role_change" }, async (ctx, fd): Promise<FormState> => {
  const id = str(fd, "id");
  const role = str(fd, "role");
  const values = { role };
  if (!isRole(role)) return { ...refusal("unknown_role"), values };
  const passwordError = await confirmPassword(ctx, fd);
  if (passwordError) return { status: "error", fieldErrors: { password: passwordError }, values };
  const r = await changeUserRole(ctx.db, actorOf(ctx), id, role);
  if (!r.ok) return { ...refusal(r.reason), values };
  redirect(`/admin/users/${id}/?saved=${r.needsTwoFactor ? "role_2fa" : "role"}`);
});

export async function suspendUserAction(prev: FormState, fd: FormData): Promise<FormState> {
  return suspend(prev, fd);
}
export async function reinstateUserAction(prev: FormState, fd: FormData): Promise<FormState> {
  return reinstate(prev, fd);
}
export async function revokeUserSessionsAction(prev: FormState, fd: FormData): Promise<FormState> {
  return revoke(prev, fd);
}
export async function changeUserRoleAction(prev: FormState, fd: FormData): Promise<FormState> {
  return changeRole(prev, fd);
}
