import { can } from "@/lib/auth/permissions";
import { isStaff, ROLE_LABELS } from "@/lib/auth/roles";
import { getViewer, mustSetUpTwoFactor } from "@/lib/auth/viewer";
import { ADMIN_SECTIONS } from "@/features/admin/sections";
import { AdminNav } from "./admin-nav";

/**
 * The admin side navigation, filtered by the viewer's permissions. Renders
 * nothing for anyone who is not staff (the page itself shows not-found).
 * Until an administrator turns on two-factor authentication, only the
 * Security page is offered (the other pages redirect there anyway).
 */
export async function AdminSidebar() {
  const viewer = await getViewer();
  if (!viewer || !isStaff(viewer.role)) return null;
  const setupOnly = mustSetUpTwoFactor(viewer);
  const items = ADMIN_SECTIONS.filter((s) => can(viewer.role, s.permission) && (!setupOnly || s.permission === "security.self")).map(
    ({ href, label }) => ({ href, label }),
  );
  return (
    <>
      <p className="mb-2 hidden text-sm text-muted-strong lg:block">
        <span className="block font-semibold text-heading">Admin</span>
        <span data-testid="admin-role">{ROLE_LABELS[viewer.role]}</span>
      </p>
      <AdminNav items={items} />
    </>
  );
}

export function AdminSidebarLoading() {
  return (
    <div aria-hidden="true" className="flex gap-1 lg:flex-col">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-11 w-36 shrink-0 animate-pulse rounded-control bg-bg-alt lg:w-full" />
      ))}
    </div>
  );
}
