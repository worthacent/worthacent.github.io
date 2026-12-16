import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { AccountNav } from "@/components/account/account-nav";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Account area (MASTER_PROMPT §20). Each page checks the session itself (lib/auth/viewer.ts). */
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <Container className="py-8 sm:py-10">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
        <aside className="min-w-0">
          <p className="mb-2 hidden text-sm font-semibold text-muted-strong lg:block">My account</p>
          <AccountNav />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </Container>
  );
}
