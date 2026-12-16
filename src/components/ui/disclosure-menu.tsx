"use client";

import { ChevronDown } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  Suspense,
  createContext,
  useCallback,
  use,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "./cn";

/** Keeps at most one menu in a group open (e.g. the header). */
const MenuGroupContext = createContext<{
  openId: string | null;
  setOpenId: (update: (current: string | null) => string | null) => void;
} | null>(null);

export function MenuGroup({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return <MenuGroupContext value={{ openId, setOpenId }}>{children}</MenuGroupContext>;
}

/**
 * Calls onChange when the route changes (a link in a panel was followed).
 * Isolated in its own Suspense boundary: the pathname is request data on
 * dynamic routes, and the menu itself must still prerender (cacheComponents).
 */
function RouteChangeWatcher({ onChange }: { onChange: () => void }) {
  const pathname = usePathname();
  const lastPathRef = useRef(pathname);
  useEffect(() => {
    if (lastPathRef.current !== pathname) {
      lastPathRef.current = pathname;
      onChange();
    }
  }, [pathname, onChange]);
  return null;
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Disclosure navigation menu (WAI-ARIA APG "disclosure navigation" pattern).
 * Our own accessible design (D-033), not the competitors' hover behaviour
 * (COMPETITOR_ANALYSIS §13.1):
 * - Opens on click, Enter, Space or ArrowDown. No hover-open.
 * - Closes on Esc (focus returns to the trigger), second click, outside click,
 *   focus leaving the menu, or navigation.
 * - ArrowUp/ArrowDown/Home/End move between links and buttons in the panel.
 *   Elements that handle arrows themselves (e.g. tabs) opt out with
 *   data-arrow-keys="self".
 */
export function DisclosureMenu({
  label,
  icon,
  children,
  wide = false,
  align = "start",
  triggerClassName,
  panelClassName,
  showChevron = true,
  onOpenChange,
}: {
  label: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  /** Panel spans the nearest positioned ancestor (mega-menu). */
  wide?: boolean;
  align?: "start" | "end";
  triggerClassName?: string;
  panelClassName?: string;
  showChevron?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const id = useId();
  const panelId = `${id}-panel`;
  const group = use(MenuGroupContext);
  const [localOpen, setLocalOpen] = useState(false);
  const open = group ? group.openId === id : localOpen;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const setOpen = useCallback(
    (next: boolean) => {
      // Functional update: several menus may close in the same tick (e.g. on navigation),
      // and none may write back a stale value.
      if (group) group.setOpenId((current) => (next ? id : current === id ? null : current));
      else setLocalOpen(next);
    },
    [group, id],
  );

  useEffect(() => onOpenChange?.(open), [open, onOpenChange]);

  const closeOnNavigate = useCallback(() => setOpen(false), [setOpen]);

  // Close on a pointer press outside the menu.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, setOpen]);

  const focusables = () => Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);

  const focusFirst = () => {
    // Wait for the panel to be shown before moving focus into it.
    requestAnimationFrame(() => focusables()[0]?.focus());
  };

  const onTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      focusFirst();
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  const onPanelKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    if ((e.target as HTMLElement).closest('[data-arrow-keys="self"]')) return;
    const items = focusables();
    if (items.length === 0) return;
    e.preventDefault();
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? items.length - 1
          : e.key === "ArrowDown"
            ? (index + 1) % items.length
            : (index - 1 + items.length) % items.length;
    items[next]?.focus();
  };

  return (
    <div
      ref={wrapperRef}
      className={cn(!wide && "relative")}
      onBlur={(e) => {
        if (open && !wrapperRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <Suspense fallback={null}>
        <RouteChangeWatcher onChange={closeOnNavigate} />
      </Suspense>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        onKeyDown={onTriggerKeyDown}
        className={cn(
          "inline-flex h-11 items-center gap-1.5 rounded-control px-3 text-[0.9375rem] font-medium text-heading transition-colors hover:bg-bg-alt",
          open && "bg-bg-alt",
          triggerClassName,
        )}
      >
        {icon}
        {label}
        {showChevron ? (
          <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", open && "rotate-180")} />
        ) : null}
      </button>
      <div
        ref={panelRef}
        id={panelId}
        hidden={!open}
        onKeyDown={onPanelKeyDown}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a[href]")) setOpen(false);
        }}
        className={cn(
          "absolute z-50 mt-2 rounded-card border border-border bg-white shadow-float",
          wide ? "inset-x-4 sm:inset-x-6" : align === "end" ? "right-0" : "left-0",
          panelClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
