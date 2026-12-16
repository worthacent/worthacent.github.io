"use client";

import Link from "next/link";
import { ChevronRight, CircleUser, LogOut, Menu, Search } from "lucide-react";
import { useState } from "react";
import { accountLinks, isRouteShown, primaryNav, routeHref, submitLinks, type NavOptions } from "@/config/navigation";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { buttonClasses } from "@/components/ui/button";
import { Logo } from "./logo";
import { PrimaryIcon, SubmitIcon } from "./nav-icons";
import { SearchCombobox } from "./search-combobox";
import type { NavPreview } from "./types";
import { useViewer } from "./use-viewer";
import { logoutAction } from "@/features/accounts/actions";

const row =
  "flex min-h-12 items-center gap-3 rounded-control px-3 text-base font-medium text-heading hover:bg-bg-alt";

/**
 * Mobile and tablet header controls: the search button below 1280px, ☰ below 1024px (D-033, COMPETITOR_ANALYSIS §12.4):
 * a search button that opens full-screen search, and ☰ that opens a full-screen
 * menu with its own ✕. Each renders only when it has content.
 */
export function HeaderMobile({ nav, preview }: { nav: NavOptions; preview?: NavPreview }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const primary = primaryNav(nav);
  const submit = submitLinks(nav);
  const account = accountLinks(nav);
  const viewer = useViewer(!nav.includePlanned);
  const user = preview?.user ?? viewer;
  const signInShown = !user && isRouteShown("signIn", nav);
  const searchShown = isRouteShown("store", nav);
  const hasMenu = primary.length > 0 || submit.length > 0 || signInShown || (user && account.length > 0);

  if (!searchShown && !hasMenu) return null;
  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="ml-auto flex items-center gap-1 xl:hidden">
      {searchShown ? (
        <>
          <IconButton label="Search stores" icon={<Search aria-hidden="true" className="size-5" />} onClick={() => setSearchOpen(true)} />
          <Dialog open={searchOpen} onClose={() => setSearchOpen(false)} title="Search stores" hideTitle fullScreen>
            {searchOpen ? (
              <SearchCombobox
                variant="mobile"
                includePlanned={nav.includePlanned}
                sampleStores={preview?.stores}
                autoFocus
                onNavigate={() => setSearchOpen(false)}
                onClose={() => setSearchOpen(false)}
              />
            ) : null}
          </Dialog>
        </>
      ) : null}

      {hasMenu ? (
        <>
          <IconButton
            label="Open menu"
            className="lg:hidden"
            aria-haspopup="dialog"
            icon={<Menu aria-hidden="true" className="size-6" />}
            onClick={() => setMenuOpen(true)}
          />
          <Dialog open={menuOpen} onClose={closeMenu} title="Menu" hideTitle fullScreen>
            <div className="flex h-full flex-col">
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
                <span onClickCapture={closeMenu}>
                  <Logo priority={false} />
                </span>
                <button
                  type="button"
                  onClick={closeMenu}
                  aria-label="Close menu"
                  className="inline-flex size-11 items-center justify-center rounded-control text-heading hover:bg-bg-alt"
                >
                  <span aria-hidden="true" className="text-2xl leading-none">
                    ✕
                  </span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-4" onClickCapture={(e) => {
                if ((e.target as HTMLElement).closest("a[href]")) closeMenu();
              }}>
                {user && account.length > 0 ? (
                  <section aria-label="Your account" className="mb-4 rounded-card border border-border p-2">
                    <p className="flex items-center gap-2 px-3 py-2 text-sm">
                      <CircleUser aria-hidden="true" className="size-5 text-muted-strong" />
                      <span className="truncate font-semibold text-heading">{user.displayName}</span>
                    </p>
                    <ul>
                      {account.map((l) => (
                        <li key={l.id}>
                          <Link href={l.href} className={row}>
                            {l.label}
                          </Link>
                        </li>
                      ))}
                      {user.staff ? (
                        <li>
                          <Link href="/admin/moderation/" className={row}>
                            Moderation queue
                          </Link>
                        </li>
                      ) : null}
                    </ul>
                    <form action={nav.includePlanned ? undefined : logoutAction}>
                      <button type={nav.includePlanned ? "button" : "submit"} className={`${row} w-full text-muted-strong`}>
                        <LogOut aria-hidden="true" className="size-5" />
                        Sign out
                      </button>
                    </form>
                  </section>
                ) : signInShown ? (
                  <Link href={routeHref("signIn")} className={buttonClasses("outline", "lg", "mb-4 w-full")}>
                    Sign in
                  </Link>
                ) : null}

                {primary.length > 0 ? (
                  <nav aria-label="Main">
                    <ul>
                      {primary.map((item) => (
                        <li key={item.id}>
                          <Link href={item.href} className={row}>
                            <PrimaryIcon id={item.id} className="size-5 text-brand-700" />
                            <span className="flex-1">{item.label}</span>
                            <ChevronRight aria-hidden="true" className="size-5 text-muted" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </nav>
                ) : null}
                {submit.length > 0 ? (
                  <section aria-labelledby="mobile-submit-heading" className="mt-3 border-t border-border pt-4">
                    <h2 id="mobile-submit-heading" className="px-3 pb-1 text-xs font-semibold tracking-wide text-muted-strong uppercase">
                      Submit
                    </h2>
                    <ul>
                      {submit.map((s) => (
                        <li key={s.id}>
                          <Link href={s.href} className={row}>
                            <SubmitIcon kind={s.icon} className="size-5 text-brand-700" />
                            {s.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

              </div>
            </div>
          </Dialog>
        </>
      ) : null}
    </div>
  );
}
