import type { Metadata } from "next";
import { Suspense } from "react";
import { Container } from "@/components/ui/container";
import { AdminSidebar, AdminSidebarLoading } from "@/components/admin/admin-sidebar";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Admin area (MASTER_PROMPT §9, §20, §23; D-074). Every page checks its own
 * permission on the server (requireAdmin in lib/auth/viewer.ts); the layout
 * only draws the frame. Private, no-store headers come from next.config.ts.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Container className="py-8 sm:py-10">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
        <aside className="min-w-0">
          <Suspense fallback={<AdminSidebarLoading />}>
            <AdminSidebar />
          </Suspense>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </Container>
  );
}
