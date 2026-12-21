/**
 * Phase 8A (D-074): staff roles, the permission table, role-change rules and
 * the two-factor input helpers. No database.
 */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { can, checkRoleChange, PERMISSIONS, permissionsFor, requiresTwoFactor, type Permission } from "@/lib/auth/permissions";
import { hasRole, isRole, isStaff, ROLE_LABELS, ROLES, type Role } from "@/lib/auth/roles";
import { groupKey, normalizeRecoveryCode, normalizeTotpCode, setupKeyFromUri } from "@/features/security/totp";
import { ADMIN_SECTIONS } from "@/features/admin/sections";
import { limitRules } from "@/lib/auth/guards";
import { base32Decode, hotp, totp } from "../support/totp";

/** PHASE_8_PLAN §2, as approved (decision B). ✓ = allowed. */
const MATRIX: Record<Permission, Record<Exclude<Role, "user">, boolean>> = {
  "dashboard.view": { moderator: true, editor: true, admin: true, super_admin: true },
  "dashboard.view_content": { moderator: false, editor: true, admin: true, super_admin: true },
  "moderation.manage": { moderator: true, editor: true, admin: true, super_admin: true },
  "catalog.manage": { moderator: false, editor: true, admin: true, super_admin: true },
  "verification.record": { moderator: true, editor: true, admin: true, super_admin: true },
  "content.manage": { moderator: false, editor: true, admin: true, super_admin: true },
  "homepage.manage": { moderator: false, editor: true, admin: true, super_admin: true },
  "affiliate.manage": { moderator: false, editor: false, admin: true, super_admin: true },
  "seo.manage": { moderator: false, editor: false, admin: true, super_admin: true },
  "import.dry_run": { moderator: false, editor: true, admin: true, super_admin: true },
  "import.commit": { moderator: false, editor: false, admin: true, super_admin: true },
  "users.view": { moderator: true, editor: false, admin: true, super_admin: true },
  "users.manage": { moderator: false, editor: false, admin: true, super_admin: true },
  "roles.assign_staff": { moderator: false, editor: false, admin: true, super_admin: true },
  "roles.assign_admin": { moderator: false, editor: false, admin: false, super_admin: true },
  "audit.view_own": { moderator: true, editor: true, admin: true, super_admin: true },
  "audit.view_all": { moderator: false, editor: false, admin: true, super_admin: true },
  "settings.manage": { moderator: false, editor: false, admin: true, super_admin: true },
  "security.self": { moderator: true, editor: true, admin: true, super_admin: true },
};

describe("roles", () => {
  it("has the five approved roles, lowest first, with labels", () => {
    expect(ROLES).toEqual(["user", "moderator", "editor", "admin", "super_admin"]);
    expect(ROLE_LABELS.super_admin).toBe("Super Administrator");
    expect(ROLE_LABELS.user).toBe("Member");
  });

  it("ranks roles and treats unknown values as a member", () => {
    expect(hasRole("super_admin", "admin")).toBe(true);
    expect(hasRole("editor", "moderator")).toBe(true);
    expect(hasRole("moderator", "editor")).toBe(false);
    expect(hasRole("root", "moderator")).toBe(false);
    expect(isRole("root")).toBe(false);
    expect(isStaff("user")).toBe(false);
    expect(isStaff(undefined)).toBe(false);
    for (const r of ["moderator", "editor", "admin", "super_admin"]) expect(isStaff(r)).toBe(true);
  });
});

describe("permission table", () => {
  it("covers every permission exactly as the approved matrix", () => {
    expect(Object.keys(MATRIX).sort()).toEqual([...PERMISSIONS].sort());
    for (const permission of PERMISSIONS) {
      for (const role of ["moderator", "editor", "admin", "super_admin"] as const) {
        expect({ permission, role, allowed: can(role, permission) }).toEqual({ permission, role, allowed: MATRIX[permission][role] });
      }
    }
  });

  it("gives members, unknown and missing roles nothing", () => {
    for (const role of ["user", "root", "", undefined, null, 3]) {
      expect(PERMISSIONS.some((p) => can(role, p))).toBe(false);
      expect(permissionsFor(role)).toEqual([]);
    }
  });

  it("requires two-factor authentication for administrators and super administrators only", () => {
    expect(ROLES.filter((r) => requiresTwoFactor(r))).toEqual(["admin", "super_admin"]);
    expect(requiresTwoFactor("root")).toBe(false);
  });

  it("only lists admin pages that exist, each behind a permission", () => {
    expect(ADMIN_SECTIONS.map((s) => s.href)).toEqual([
      "/admin/", "/admin/reports/", "/admin/moderation/", "/admin/submissions/", "/admin/reviews/", "/admin/verifications/", "/admin/stores/", "/admin/categories/", "/admin/coupons/", "/admin/deals/", "/admin/articles/", "/admin/authors/", "/admin/media/", "/admin/homepage/", "/admin/seo/", "/admin/redirects/", "/admin/import/", "/admin/users/", "/admin/affiliate-links/", "/admin/audit-logs/", "/admin/settings/", "/admin/security/",
    ]);
    for (const s of ADMIN_SECTIONS) expect(existsSync(`src/app/(site)${s.href}page.tsx`), s.href).toBe(true);
    const visible = (role: Role) => ADMIN_SECTIONS.filter((s) => can(role, s.permission)).map((s) => s.href);
    // §2 matrix (D-078, D-079, D-080): moderators moderate and view users; editors manage
    // the catalog, media, homepage and dry-run imports but not users or affiliate links;
    // moderators also record verifications; editors write articles and author profiles (D-081);
    // moderators and editors see their own audit entries; administrators see everything.
    expect(visible("moderator")).toEqual(["/admin/", "/admin/moderation/", "/admin/submissions/", "/admin/reviews/", "/admin/verifications/", "/admin/users/", "/admin/audit-logs/", "/admin/security/"]);
    expect(visible("editor")).toEqual([
      "/admin/", "/admin/reports/", "/admin/moderation/", "/admin/submissions/", "/admin/reviews/", "/admin/verifications/", "/admin/stores/", "/admin/categories/", "/admin/coupons/", "/admin/deals/", "/admin/articles/", "/admin/authors/", "/admin/media/", "/admin/homepage/", "/admin/import/", "/admin/audit-logs/", "/admin/security/",
    ]);
    for (const role of ["admin", "super_admin"] as const) {
      expect(ADMIN_SECTIONS.every((s) => can(role, s.permission))).toBe(true);
    }
  });
});

describe("role changes", () => {
  const base = { actorId: "a", targetId: "t", superAdminCount: 2 };

  it("refuses changing your own role, whatever your rank", () => {
    expect(checkRoleChange({ ...base, targetId: "a", actorRole: "super_admin", current: "super_admin", next: "user" })).toEqual({ ok: false, reason: "self" });
    expect(checkRoleChange({ ...base, targetId: "a", actorRole: "admin", current: "admin", next: "super_admin" })).toEqual({ ok: false, reason: "self" });
  });

  it("lets administrators manage member, moderator and editor roles only", () => {
    expect(checkRoleChange({ ...base, actorRole: "admin", current: "user", next: "editor" }).ok).toBe(true);
    expect(checkRoleChange({ ...base, actorRole: "admin", current: "editor", next: "moderator" }).ok).toBe(true);
    expect(checkRoleChange({ ...base, actorRole: "admin", current: "editor", next: "admin" })).toEqual({ ok: false, reason: "not_permitted" });
    expect(checkRoleChange({ ...base, actorRole: "admin", current: "admin", next: "user" })).toEqual({ ok: false, reason: "not_permitted" });
    expect(checkRoleChange({ ...base, actorRole: "admin", current: "super_admin", next: "editor" })).toEqual({ ok: false, reason: "not_permitted" });
  });

  it("refuses moderators and editors entirely (no privilege escalation)", () => {
    for (const actorRole of ["moderator", "editor", "user"] as const) {
      expect(checkRoleChange({ ...base, actorRole, current: "user", next: "moderator" })).toEqual({ ok: false, reason: "not_permitted" });
    }
  });

  it("lets super administrators manage every role but never the last super administrator", () => {
    expect(checkRoleChange({ ...base, actorRole: "super_admin", current: "user", next: "super_admin" }).ok).toBe(true);
    expect(checkRoleChange({ ...base, actorRole: "super_admin", current: "super_admin", next: "admin" }).ok).toBe(true);
    expect(checkRoleChange({ ...base, superAdminCount: 1, actorRole: "super_admin", current: "super_admin", next: "admin" })).toEqual({
      ok: false,
      reason: "last_super_admin",
    });
  });

  it("refuses unknown roles and no-op changes", () => {
    expect(checkRoleChange({ ...base, actorRole: "super_admin", current: "user", next: "owner" })).toEqual({ ok: false, reason: "unknown_role" });
    expect(checkRoleChange({ ...base, actorRole: "super_admin", current: "editor", next: "editor" })).toEqual({ ok: false, reason: "no_change" });
  });
});

describe("two-factor input helpers", () => {
  it("extracts and groups the setup key from an otpauth URI", () => {
    const uri = "otpauth://totp/WorthACent:staff%40e2e-test.example?secret=JBSWY3DPEHPK3PXP&issuer=WorthACent&algorithm=SHA1&digits=6&period=30";
    expect(setupKeyFromUri(uri)).toBe("JBSWY3DPEHPK3PXP");
    expect(groupKey("JBSWY3DPEHPK3PXP")).toBe("JBSW Y3DP EHPK 3PXP");
    expect(setupKeyFromUri("https://example.com/?secret=JBSWY3DPEHPK3PXP")).toBeNull();
    expect(setupKeyFromUri("otpauth://totp/x?secret=not*base32")).toBeNull();
    expect(setupKeyFromUri("not a url")).toBeNull();
  });

  it("normalizes codes and rejects anything else", () => {
    expect(normalizeTotpCode(" 123 456 ")).toBe("123456");
    expect(normalizeTotpCode("123-456")).toBe("123456");
    expect(normalizeTotpCode("12345")).toBeNull();
    expect(normalizeTotpCode("12345a")).toBeNull();
    expect(normalizeRecoveryCode("aB3dE-9xY2z")).toBe("aB3dE-9xY2z");
    expect(normalizeRecoveryCode("aB3dE9xY2z")).toBe("aB3dE-9xY2z");
    expect(normalizeRecoveryCode("aB3dE-9xY2")).toBeNull();
    expect(normalizeRecoveryCode("aB3dE-9x$2z")).toBeNull();
  });

  it("the test TOTP helper matches the RFC 6238 SHA-1 test vectors", () => {
    // RFC 6238 Appendix B key "12345678901234567890" (8-digit vectors, last 6 digits compared).
    const key = Buffer.from("12345678901234567890");
    expect(base32Decode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ")).toEqual(key);
    expect(hotp(key, Math.floor(59 / 30), 8)).toBe("94287082");
    expect(hotp(key, Math.floor(1111111109 / 30), 8)).toBe("07081804");
    expect(totp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 1111111109_000)).toBe("081804");
  });
});

describe("rate limits for the new scopes", () => {
  it("limits the sign-in code step per challenge and admin actions per account", () => {
    process.env.HASH_SECRET ??= "unit-test-only-hash-secret-0123456789abcdef";
    const day = "2026-12-18";
    expect(limitRules("two-factor", { userId: "challenge:abc", day }).map((r) => [r.limit, r.windowSeconds])).toEqual([[10, 900]]);
    expect(limitRules("security-settings", { userId: "u", day }).map((r) => r.limit)).toEqual([20]);
    expect(limitRules("admin", { userId: "u", day }).map((r) => r.limit)).toEqual([300]);
  });
});
