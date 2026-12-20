/**
 * The single staff permission table (PHASE_8_PLAN §2, approved decision B,
 * D-074). Every admin page and Server Action checks a permission from this
 * table on the server; navigation uses the same table only to decide which
 * links to show. A missing or unknown role has no permissions.
 */
import { isRole, roleRank, type Role } from "./roles";

export const PERMISSIONS = [
  "dashboard.view",
  "dashboard.view_content", // content and click figures (everyone except moderators)
  "moderation.manage",
  "catalog.manage", // stores, categories, coupons, deals
  "verification.record",
  "content.manage", // articles, authors, media
  "homepage.manage",
  "affiliate.manage",
  "seo.manage", // SEO settings and redirects
  "import.dry_run",
  "import.commit",
  "users.view",
  "users.manage", // suspend, history
  "roles.assign_staff", // moderator and editor
  "roles.assign_admin", // administrator and super administrator
  "audit.view_own",
  "audit.view_all",
  "settings.manage",
  "security.self", // own two-factor and sessions
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const MODERATOR: readonly Permission[] = [
  "dashboard.view",
  "moderation.manage",
  "verification.record",
  "users.view",
  "audit.view_own",
  "security.self",
];

const EDITOR: readonly Permission[] = [
  "dashboard.view",
  "dashboard.view_content",
  "moderation.manage",
  "catalog.manage",
  "verification.record",
  "content.manage",
  "homepage.manage",
  "import.dry_run",
  "audit.view_own",
  "security.self",
];

const ADMIN: readonly Permission[] = [
  "dashboard.view",
  "dashboard.view_content",
  "moderation.manage",
  "catalog.manage",
  "verification.record",
  "content.manage",
  "homepage.manage",
  "affiliate.manage",
  "seo.manage",
  "import.dry_run",
  "import.commit",
  "users.view",
  "users.manage",
  "roles.assign_staff",
  "audit.view_own",
  "audit.view_all",
  "settings.manage",
  "security.self",
];

const SUPER_ADMIN: readonly Permission[] = [...ADMIN, "roles.assign_admin"];

const TABLE: Record<Role, ReadonlySet<Permission>> = {
  user: new Set(),
  moderator: new Set(MODERATOR),
  editor: new Set(EDITOR),
  admin: new Set(ADMIN),
  super_admin: new Set(SUPER_ADMIN),
};

export function can(role: unknown, permission: Permission): boolean {
  return isRole(role) && TABLE[role].has(permission);
}

export function permissionsFor(role: unknown): readonly Permission[] {
  return isRole(role) ? PERMISSIONS.filter((p) => TABLE[role].has(p)) : [];
}

/** Administrators and super administrators must use authenticator-app 2FA. */
export function requiresTwoFactor(role: unknown): boolean {
  return roleRank(role) >= roleRank("admin");
}

export type RoleChangeRefusal =
  | "self"
  | "unknown_role"
  | "no_change"
  | "not_permitted"
  | "last_super_admin";

/**
 * Whether `actor` may move a target account from `current` to `next`.
 * Administrators manage user/moderator/editor accounts only; super
 * administrators manage every role. Nobody changes their own role. The
 * last-super-administrator rule needs a database count, so it is passed in.
 */
export function checkRoleChange(input: {
  actorId: string;
  actorRole: unknown;
  targetId: string;
  current: unknown;
  next: unknown;
  superAdminCount: number;
}): { ok: true } | { ok: false; reason: RoleChangeRefusal } {
  const { actorId, actorRole, targetId, current, next, superAdminCount } = input;
  if (!isRole(next) || !isRole(current) || !isRole(actorRole)) return { ok: false, reason: "unknown_role" };
  if (actorId === targetId) return { ok: false, reason: "self" };
  if (current === next) return { ok: false, reason: "no_change" };
  const touchesAdminTier = roleRank(current) >= roleRank("admin") || roleRank(next) >= roleRank("admin");
  const needed: Permission = touchesAdminTier ? "roles.assign_admin" : "roles.assign_staff";
  if (!can(actorRole, needed)) return { ok: false, reason: "not_permitted" };
  if (current === "super_admin" && superAdminCount <= 1) return { ok: false, reason: "last_super_admin" };
  return { ok: true };
}
