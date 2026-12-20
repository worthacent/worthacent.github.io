/**
 * Account roles. Phase 7 (D-071) approved user, moderator and admin; Phase 8
 * (D-074, owner-approved decision B) adds editor and super_admin. Roles are
 * never accepted from user input: sign-up always creates "user". Role changes
 * happen only through the server-side CLI (`npm run admin:role`) or, later,
 * the permission-checked admin user screens.
 */
export const ROLES = ["user", "moderator", "editor", "admin", "super_admin"] as const;
export type Role = (typeof ROLES)[number];

/** Staff roles, lowest first. */
export const STAFF_ROLES = ["moderator", "editor", "admin", "super_admin"] as const satisfies readonly Role[];
export type StaffRole = (typeof STAFF_ROLES)[number];

const RANK: Record<Role, number> = { user: 0, moderator: 1, editor: 2, admin: 3, super_admin: 4 };

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Unknown or missing roles are treated as the lowest role. */
export function roleRank(role: unknown): number {
  return isRole(role) ? RANK[role] : 0;
}

/** Unknown or missing roles are treated as the lowest role. */
export function hasRole(role: unknown, minimum: Role): boolean {
  return roleRank(role) >= RANK[minimum];
}

export function isStaff(role: unknown): role is StaffRole {
  return hasRole(role, "moderator");
}

export const ROLE_LABELS: Record<Role, string> = {
  user: "Member",
  moderator: "Moderator",
  editor: "Editor",
  admin: "Administrator",
  super_admin: "Super Administrator",
};
