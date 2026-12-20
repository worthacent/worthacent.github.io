import "server-only";
import { ObjectId, type Db, type Filter } from "mongodb";
import { col } from "@/lib/db/collections";
import { escapeRegex } from "@/lib/text";
import { can, checkRoleChange, requiresTwoFactor, type RoleChangeRefusal } from "@/lib/auth/permissions";
import { isRole, roleRank, ROLES, type Role } from "@/lib/auth/roles";
import { appendAuditLog } from "@/features/admin/audit-repository";
import { PAGE_SIZE } from "@/features/admin/catalog/shared";
import type { UserDoc, UserStatus } from "@/features/users/model";

/**
 * Users and staff in the admin area (Phase 8C, D-079).
 *
 * Who may act on whom:
 * - viewing the directory needs `users.view`; suspending, reinstating and
 *   ending sessions need `users.manage`, and the target's role must rank
 *   BELOW the actor's (an administrator manages members, moderators and
 *   editors; a super administrator also manages administrators). Nobody acts
 *   on their own account here, and no one can suspend a super administrator.
 * - role changes follow `checkRoleChange` (the §2 matrix) plus the CLI's two
 *   rules: the last super administrator and the last account with
 *   administrator rights keep their role.
 * Every change is conditional on the state that was read, ends the target's
 * sessions where it matters, and is audit-logged.
 */

const isHex = (v: string) => /^[0-9a-f]{24}$/.test(v);
const roleOf = (u: { role?: unknown }): Role => (isRole(u.role) ? u.role : "user");
const statusOf = (u: { status?: unknown }): UserStatus => (u.status === "suspended" ? "suspended" : "active");

export type UserListQuery = { q?: string; role?: string; status?: string; page?: number };
export type UserListRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: Date;
};

export async function listUsers(db: Db, query: UserListQuery): Promise<{ rows: UserListRow[]; total: number; page: number; pages: number }> {
  const and: Filter<UserDoc>[] = [];
  const q = (query.q ?? "").trim().slice(0, 100);
  if (q) and.push({ $or: [{ name: { $regex: escapeRegex(q), $options: "i" } }, { email: { $regex: escapeRegex(q.toLowerCase()) } }] });
  if (query.role && isRole(query.role)) and.push(query.role === "user" ? { $or: [{ role: "user" }, { role: { $exists: false } }] } : { role: query.role });
  if (query.status === "suspended") and.push({ status: "suspended" });
  if (query.status === "active") and.push({ status: { $ne: "suspended" } });
  const filter: Filter<UserDoc> = and.length ? { $and: and } : {};
  const total = await col(db, "users").countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, query.page ?? 1), pages);
  const users = await col(db, "users")
    .find(filter, { projection: { name: 1, email: 1, role: 1, status: 1, emailVerified: 1, twoFactorEnabled: 1, createdAt: 1 } })
    .sort({ createdAt: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE)
    .toArray();
  return {
    rows: users.map((u) => ({
      id: u._id.toHexString(),
      name: u.name,
      email: u.email,
      role: roleOf(u),
      status: statusOf(u),
      emailVerified: u.emailVerified === true,
      twoFactorEnabled: u.twoFactorEnabled === true,
      createdAt: u.createdAt,
    })),
    total,
    page,
    pages,
  };
}

export type UserProfile = UserListRow & {
  updatedAt: Date;
  suspendedAt?: Date;
  suspensionReason?: string;
  suspendedByName?: string;
  sessions: { id: string; device: string; createdAt: Date; lastActiveAt: Date; expiresAt: Date }[];
  contributions: {
    submissions: { id: string; type: string; title: string; status: string; createdAt: Date }[];
    reviews: { id: string; title: string; rating: number; status: string; updatedAt: Date }[];
    counts: { submissions: number; reviews: number; saved: number; reports: number };
  };
};

export async function loadUserProfile(db: Db, id: string, now = new Date()): Promise<UserProfile | null> {
  if (!isHex(id)) return null;
  const _id = new ObjectId(id);
  const u = await col(db, "users").findOne({ _id });
  if (!u) return null;
  const [sessions, submissions, reviews, counts, suspendedBy] = await Promise.all([
    // Token values are never read.
    col(db, "sessions").find({ userId: _id, expiresAt: { $gt: now } }, { projection: { userAgent: 1, createdAt: 1, updatedAt: 1, expiresAt: 1 } }).sort({ updatedAt: -1 }).limit(20).toArray(),
    col(db, "submissions").find({ submitterId: _id }, { projection: { type: 1, payload: 1, status: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(10).toArray(),
    col(db, "reviews").find({ userId: _id }, { projection: { title: 1, rating: 1, status: 1, updatedAt: 1 } }).sort({ updatedAt: -1 }).limit(10).toArray(),
    Promise.all([
      col(db, "submissions").countDocuments({ submitterId: _id }),
      col(db, "reviews").countDocuments({ userId: _id }),
      col(db, "saved_items").countDocuments({ userId: _id }),
      col(db, "review_reports").countDocuments({ reporterId: _id }),
    ]),
    u.suspendedBy instanceof ObjectId ? col(db, "users").findOne({ _id: u.suspendedBy }, { projection: { name: 1 } }) : Promise.resolve(null),
  ]);
  return {
    id,
    name: u.name,
    email: u.email,
    role: roleOf(u),
    status: statusOf(u),
    emailVerified: u.emailVerified === true,
    twoFactorEnabled: u.twoFactorEnabled === true,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    ...(u.suspendedAt ? { suspendedAt: u.suspendedAt } : {}),
    ...(u.suspensionReason ? { suspensionReason: u.suspensionReason } : {}),
    ...(suspendedBy ? { suspendedByName: suspendedBy.name } : {}),
    sessions: sessions.map((s) => ({ id: s._id.toHexString(), device: s.userAgent || "Unknown device", createdAt: s.createdAt, lastActiveAt: s.updatedAt, expiresAt: s.expiresAt })),
    contributions: {
      submissions: submissions.map((s) => ({
        id: s._id.toHexString(),
        type: s.type,
        title: String((s.payload as { title?: unknown }).title ?? "(no title)"),
        status: s.status,
        createdAt: s.createdAt,
      })),
      reviews: reviews.map((r) => ({ id: r._id.toHexString(), title: r.title, rating: r.rating, status: r.status, updatedAt: r.updatedAt })),
      counts: { submissions: counts[0], reviews: counts[1], saved: counts[2], reports: counts[3] },
    },
  };
}

/* -------------------------------- changes --------------------------------- */

export type Actor = { userId: string; role: Role };
export type ManageRefusal = "not_found" | "self" | "not_permitted" | "already" | "conflict";

/** True when `actor` may suspend, reinstate or sign out an account with role `target`. */
export function canManageAccount(actorRole: unknown, targetRole: Role): boolean {
  return can(actorRole, "users.manage") && targetRole !== "super_admin" && roleRank(targetRole) < roleRank(actorRole);
}

async function target(db: Db, actor: Actor, id: string): Promise<{ ok: true; user: UserDoc } | { ok: false; reason: ManageRefusal }> {
  if (!isHex(id)) return { ok: false, reason: "not_found" };
  if (id === actor.userId) return { ok: false, reason: "self" };
  const user = await col(db, "users").findOne({ _id: new ObjectId(id) });
  if (!user) return { ok: false, reason: "not_found" };
  if (!canManageAccount(actor.role, roleOf(user))) return { ok: false, reason: "not_permitted" };
  return { ok: true, user };
}

const roleFilter = (role: Role) => (role === "user" ? { $in: ["user", null] } : role);

export async function suspendUser(db: Db, actor: Actor, id: string, reason: string, now = new Date()): Promise<{ ok: true; sessionsEnded: number } | { ok: false; reason: ManageRefusal }> {
  const t = await target(db, actor, id);
  if (!t.ok) return t;
  if (statusOf(t.user) === "suspended") return { ok: false, reason: "already" };
  // Conditional on the role and status read, so a concurrent promotion cannot slip past the rank check.
  const r = await col(db, "users").updateOne(
    { _id: t.user._id, role: roleFilter(roleOf(t.user)) as never, status: { $ne: "suspended" } },
    { $set: { status: "suspended", suspendedAt: now, suspendedBy: new ObjectId(actor.userId), suspensionReason: reason, updatedAt: now } },
  );
  if (r.modifiedCount !== 1) return { ok: false, reason: "conflict" };
  const ended = await col(db, "sessions").deleteMany({ userId: t.user._id });
  await appendAuditLog(
    db,
    { actorId: new ObjectId(actor.userId), action: "user.suspend", entity: "users", entityId: id, before: { status: "active" }, after: { status: "suspended", reason, sessionsEnded: ended.deletedCount } },
    now,
  );
  return { ok: true, sessionsEnded: ended.deletedCount };
}

export async function reinstateUser(db: Db, actor: Actor, id: string, now = new Date()): Promise<{ ok: true } | { ok: false; reason: ManageRefusal }> {
  const t = await target(db, actor, id);
  if (!t.ok) return t;
  if (statusOf(t.user) !== "suspended") return { ok: false, reason: "already" };
  const r = await col(db, "users").updateOne(
    { _id: t.user._id, status: "suspended" },
    { $set: { status: "active", updatedAt: now }, $unset: { suspendedAt: "", suspendedBy: "", suspensionReason: "" } },
  );
  if (r.modifiedCount !== 1) return { ok: false, reason: "conflict" };
  await appendAuditLog(
    db,
    { actorId: new ObjectId(actor.userId), action: "user.reinstate", entity: "users", entityId: id, before: { status: "suspended", reason: t.user.suspensionReason ?? null }, after: { status: "active" } },
    now,
  );
  return { ok: true };
}

export async function revokeUserSessions(db: Db, actor: Actor, id: string, now = new Date()): Promise<{ ok: true; ended: number } | { ok: false; reason: ManageRefusal }> {
  const t = await target(db, actor, id);
  if (!t.ok) return t;
  const ended = await col(db, "sessions").deleteMany({ userId: t.user._id });
  await appendAuditLog(db, { actorId: new ObjectId(actor.userId), action: "user.sessions_revoke", entity: "users", entityId: id, after: { sessionsEnded: ended.deletedCount } }, now);
  return { ok: true, ended: ended.deletedCount };
}

export type RoleChangeResult =
  | { ok: true; from: Role; to: Role; needsTwoFactor: boolean }
  | { ok: false; reason: RoleChangeRefusal | "not_found" | "unverified" | "suspended" | "last_administrator" | "conflict" };

/** The roles this actor could give to an account that currently has `current`. */
export function assignableRoles(actor: Actor, targetId: string, current: Role): Role[] {
  return ROLES.filter(
    (next) => next !== current && checkRoleChange({ actorId: actor.userId, actorRole: actor.role, targetId, current, next, superAdminCount: 2 }).ok,
  );
}

const ADMIN_TIER = { $in: ["admin", "super_admin"] as Role[] };

export async function changeUserRole(db: Db, actor: Actor, id: string, next: Role, now = new Date()): Promise<RoleChangeResult> {
  if (!isHex(id)) return { ok: false, reason: "not_found" };
  const user = await col(db, "users").findOne({ _id: new ObjectId(id) });
  if (!user) return { ok: false, reason: "not_found" };
  const current = roleOf(user);
  const superAdminCount = await col(db, "users").countDocuments({ role: "super_admin" });
  const check = checkRoleChange({ actorId: actor.userId, actorRole: actor.role, targetId: id, current, next, superAdminCount });
  if (!check.ok) return check;
  if (roleRank(next) > roleRank("user")) {
    // Staff accounts must have a confirmed email and must not be suspended.
    if (!user.emailVerified) return { ok: false, reason: "unverified" };
    if (statusOf(user) === "suspended") return { ok: false, reason: "suspended" };
  }
  const losesAdmin = roleRank(current) >= roleRank("admin") && roleRank(next) < roleRank("admin");
  if (losesAdmin && (await col(db, "users").countDocuments({ role: ADMIN_TIER })) <= 1) return { ok: false, reason: "last_administrator" };

  const r = await col(db, "users").updateOne({ _id: user._id, role: roleFilter(current) as never }, { $set: { role: next, updatedAt: now } });
  if (r.modifiedCount !== 1) return { ok: false, reason: "conflict" };
  // Compensating check: two super administrators demoting each other at the
  // same moment could both pass the count above. Whoever sees none left
  // undoes their own change, so the site never ends up without one.
  if (current === "super_admin" && (await col(db, "users").countDocuments({ role: "super_admin" })) === 0) {
    await col(db, "users").updateOne({ _id: user._id, role: next }, { $set: { role: current, updatedAt: now } });
    return { ok: false, reason: "last_super_admin" };
  }
  if (losesAdmin && (await col(db, "users").countDocuments({ role: ADMIN_TIER })) === 0) {
    await col(db, "users").updateOne({ _id: user._id, role: next }, { $set: { role: current, updatedAt: now } });
    return { ok: false, reason: "last_administrator" };
  }
  // The new permissions apply at once: the account signs in again.
  const ended = await col(db, "sessions").deleteMany({ userId: user._id });
  await appendAuditLog(
    db,
    { actorId: new ObjectId(actor.userId), action: "user.role_change", entity: "users", entityId: id, before: { role: current }, after: { role: next, sessionsEnded: ended.deletedCount } },
    now,
  );
  return { ok: true, from: current, to: next, needsTwoFactor: requiresTwoFactor(next) && user.twoFactorEnabled !== true };
}
