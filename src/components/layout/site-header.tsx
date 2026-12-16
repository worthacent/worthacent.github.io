import { Suspense } from "react";
import type { NavOptions } from "@/config/navigation";
import { cn } from "@/components/ui/cn";
import { Container } from "@/components/ui/container";
import { HeaderDesktop } from "./header-desktop";
import { HeaderMobile } from "./header-mobile";
import { Logo } from "./logo";
import type { NavPreview } from "./types";
import { NavigationWatcher } from "./use-viewer";

/**
 * Site header (D-033). Production renders only links whose pages exist
 * (D-032); `preview` is passed ONLY by the development showcase.
 */
export function SiteHeader({ preview, sticky = true }: { preview?: NavPreview; sticky?: boolean }) {
  const nav: NavOptions = { includePlanned: preview !== undefined };
  return (
    <header className={cn("z-40 border-b border-border bg-white", sticky && "sticky top-0")}>
      <Container className="relative flex h-16 items-center gap-3 lg:gap-4 xl:gap-3">
        <Logo />
        <HeaderDesktop nav={nav} preview={preview} />
        <HeaderMobile nav={nav} preview={preview} />
        {preview === undefined ? (
          <Suspense fallback={null}>
            <NavigationWatcher />
          </Suspense>
        ) : null}
      </Container>
    </header>
  );
}
