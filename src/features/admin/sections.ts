import type { Permission } from "@/lib/auth/permissions";

/**
 * Admin navigation. Only pages that exist are listed (no placeholder links);
 * Phase 8B–8E add their sections here as each one is built. Showing a link is
 * not the protection: every page checks its permission on the server.
 */
export type AdminSection = { href: string; label: string; permission: Permission };

export const ADMIN_SECTIONS: readonly AdminSection[] = [
  { href: "/admin/", label: "Dashboard", permission: "dashboard.view" },
  // Phase 9 (D-082).
  { href: "/admin/reports/", label: "Reports", permission: "dashboard.view_content" },
  { href: "/admin/moderation/", label: "Moderation queue", permission: "moderation.manage" },
  // Phase 8C (D-079).
  { href: "/admin/submissions/", label: "Submissions", permission: "moderation.manage" },
  { href: "/admin/reviews/", label: "Reviews", permission: "moderation.manage" },
  { href: "/admin/verifications/", label: "Verifications", permission: "verification.record" },
  // Phase 8B (D-078).
  { href: "/admin/stores/", label: "Merchants", permission: "catalog.manage" },
  { href: "/admin/categories/", label: "Categories", permission: "catalog.manage" },
  { href: "/admin/coupons/", label: "Coupons", permission: "catalog.manage" },
  { href: "/admin/deals/", label: "Deals", permission: "catalog.manage" },
  // Phase 8E (D-081).
  { href: "/admin/articles/", label: "Articles", permission: "content.manage" },
  { href: "/admin/authors/", label: "Authors", permission: "content.manage" },
  { href: "/admin/media/", label: "Media", permission: "content.manage" },
  { href: "/admin/homepage/", label: "Homepage", permission: "homepage.manage" },
  { href: "/admin/seo/", label: "SEO", permission: "seo.manage" },
  { href: "/admin/redirects/", label: "Redirects", permission: "seo.manage" },
  { href: "/admin/import/", label: "Import and export", permission: "import.dry_run" },
  { href: "/admin/users/", label: "Users", permission: "users.view" },
  { href: "/admin/affiliate-links/", label: "Affiliate links", permission: "affiliate.manage" },
  { href: "/admin/audit-logs/", label: "Audit log", permission: "audit.view_own" },
  { href: "/admin/settings/", label: "Settings", permission: "settings.manage" },
  { href: "/admin/security/", label: "Security", permission: "security.self" },
];
