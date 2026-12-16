"use client";

import Link from "next/link";
import { CircleUser, LogOut, Plus } from "lucide-react";
import { accountLinks, primaryNav, routeHref, submitLinks, isRouteShown, type NavOptions } from "@/config/navigation";
import { DisclosureMenu, MenuGroup } from "@/components/ui/disclosure-menu";
import { buttonClasses } from "@/components/ui/button";
import { PrimaryIcon, SubmitIcon } from "./nav-icons";
import { CategoriesPanel, HolidaysPanel, StoresPanel } from "./nav-panels";
import { SearchCombobox } from "./search-combobox";
import type { NavPreview } from "./types";
import { useViewer } from "./use-viewer";
import { logoutAction } from "@/features/accounts/actions";

const menuItem =
  "flex min-h-11 items-center gap-3 rounded-control px-3 text-sm text-heading hover:bg-bg-alt hover:text-brand-700";

/**
 * Desktop (≥1024px) header row: nav menus, search, account, Submit +.
 * The inline search box needs ≥1280px; from 1024 to 1279px HeaderMobile shows a
 * search button instead (measured: the full row overflows a 1024px viewport).
 */
export function HeaderDesktop({ nav, preview }: { nav: NavOptions; preview?: NavPreview }) {
  const primary = primaryNav(nav);
  const submit = submitLinks(nav);
  const account = accountLinks(nav);
  const searchShown = isRouteShown("store", nav);
  const signInShown = isRouteShown("signIn", nav);
  const viewer = useViewer(!nav.includePlanned);
  const user = preview?.user ?? viewer;

  return (
    <MenuGroup>
      {primary.length > 0 ? (
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {primary.map((item) => (
              <li key={item.id}>
                {item.menu ? (
                  <DisclosureMenu
                    label={item.label}
                    icon={item.id === "holidays" ? <PrimaryIcon id="holidays" className="size-4 text-brand-700" /> : undefined}
                    wide={item.id !== "holidays"}
                    triggerClassName="xl:px-2.5"
                  >
                    {item.id === "stores" ? (
                      <StoresPanel sampleStores={preview?.stores} nav={nav} />
                    ) : item.id === "categories" ? (
                      <CategoriesPanel categories={preview?.categories} nav={nav} />
                    ) : (
                      <HolidaysPanel holidays={preview?.holidays} nav={nav} />
                    )}
                  </DisclosureMenu>
                ) : (
                  <Link
                    href={item.href}
                    className="inline-flex h-11 items-center rounded-control px-3 text-[0.9375rem] font-medium text-heading hover:bg-bg-alt xl:px-2.5"
                  >
                    {item.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {searchShown ? (
        <SearchCombobox includePlanned={nav.includePlanned} sampleStores={preview?.stores} className="hidden max-w-56 min-w-0 flex-1 xl:block" />
      ) : null}

      <div className="hidden shrink-0 items-center gap-2 lg:order-last lg:flex xl:ml-auto">
        {user && account.length > 0 ? (
          <DisclosureMenu
            label={
              <span className="max-w-20 truncate" title={user.displayName}>
                {user.displayName}
              </span>
            }
            icon={<CircleUser aria-hidden="true" className="size-5 text-muted-strong" />}
            align="end"
          >
            {/* Never taller than the viewport below the header: the list scrolls, so Sign out stays reachable. */}
            <div className="max-h-[calc(100dvh-6rem)] w-64 overflow-y-auto overscroll-contain p-2" data-testid="account-panel">
              <p className="border-b border-border px-3 pt-1 pb-3 text-sm">
                <span className="block text-muted-strong">Signed in as</span>
                <span className="block truncate font-semibold text-heading">{user.displayName}</span>
              </p>
              <ul className="pt-1">
                {account.map((l) => (
                  <li key={l.id}>
                    <Link href={l.href} className={menuItem}>
                      {l.label}
                    </Link>
                  </li>
                ))}
                {user.staff ? (
                  <li>
                    <Link href="/admin/moderation/" className={menuItem}>
                      Moderation queue
                    </Link>
                  </li>
                ) : null}
              </ul>
              <form action={nav.includePlanned ? undefined : logoutAction} className="mt-1 border-t border-border pt-1">
                <button type={nav.includePlanned ? "button" : "submit"} className={`${menuItem} w-full`}>
                  <LogOut aria-hidden="true" className="size-5 text-muted-strong" />
                  Sign out
                </button>
              </form>
            </div>
          </DisclosureMenu>
        ) : !user && signInShown ? (
          <Link href={routeHref("signIn")} className={buttonClasses("ghost", "md")}>
            Sign in
          </Link>
        ) : null}

        {submit.length > 0 ? (
          <DisclosureMenu
            label="Submit"
            icon={<Plus aria-hidden="true" className="size-4" />}
            align="end"
            showChevron={false}
            triggerClassName="bg-brand-700 text-white hover:bg-brand-900 aria-expanded:bg-brand-900 px-4"
          >
            <ul className="w-60 p-2">
              {submit.map((s) => (
                <li key={s.id}>
                  <Link href={s.href} className={menuItem}>
                    <SubmitIcon kind={s.icon} className="size-5 text-brand-700" />
                    {s.label}
                  </Link>
                </li>
              ))}
            </ul>
          </DisclosureMenu>
        ) : null}
      </div>
    </MenuGroup>
  );
}
