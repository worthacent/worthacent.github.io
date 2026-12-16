/**
 * Account roles (D-071). Approved for Phase 7: user, moderator, admin.
 * MASTER_PROMPT §20 also proposes editor and super administrator; they are
 * added with the Phase 8 admin area. Roles are never accepted from user
 * input: sign-up always creates "user", and only the server-side CLI
 * (`npm run admin:role`) changes a role.
 */
export const ROLES = ["user", "moderator", "admin"] as const;
export type Role = (typeof ROLES)[number];

const RANK: Record<Role, number> = { user: 0, moderator: 1, admin: 2 };

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Unknown or missing roles are treated as the lowest role. */
export function hasRole(role: unknown, minimum: Role): boolean {
  return (isRole(role) ? RANK[role] : 0) >= RANK[minimum];
}

export const ROLE_LABELS: Record<Role, string> = { user: "Member", moderator: "Moderator", admin: "Administrator" };
