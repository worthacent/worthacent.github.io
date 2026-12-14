"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "./cn";

/**
 * Modal dialog on the native <dialog> element (showModal): the browser makes
 * the rest of the page inert and keeps focus inside. Esc and the close button
 * call `onClose`; focus returns to the element that opened it; page scroll is
 * locked while open. Base for the mobile menu, mobile search and (Phase 4) the
 * coupon reveal modal.
 */
export function Dialog({
  open,
  onClose,
  title,
  hideTitle = false,
  children,
  fullScreen = false,
  closeOnBackdrop = true,
  className,
  showCloseButton = true,
  initialFocusRef,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  hideTitle?: boolean;
  children: ReactNode;
  fullScreen?: boolean;
  closeOnBackdrop?: boolean;
  className?: string;
  showCloseButton?: boolean;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      returnFocusRef.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
      document.documentElement.style.overflow = "hidden";
      initialFocusRef?.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
    if (!open) {
      document.documentElement.style.overflow = "";
      returnFocusRef.current?.focus?.();
      returnFocusRef.current = null;
    }
  }, [open, initialFocusRef]);

  // Unmounting while open must not leave the page scroll-locked.
  useEffect(() => () => void (document.documentElement.style.overflow = ""), []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        // Keep Tab inside the dialog (APG): native modal dialogs let focus leave to the browser UI.
        if (e.key !== "Tab") return;
        const items = Array.from(
          e.currentTarget.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
        const first = items[0];
        const last = items.at(-1);
        if (!first || !last) return;
        if (e.shiftKey && (document.activeElement === first || document.activeElement === e.currentTarget)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }}
      onCancel={(e) => {
        e.preventDefault(); // Esc: let React state drive closing
        onClose();
      }}
      onClick={(e) => {
        if (closeOnBackdrop && !fullScreen && e.target === e.currentTarget) onClose();
      }}
      className={cn(
        "bg-white p-0 text-body",
        fullScreen
          ? "m-0 h-dvh max-h-none w-screen max-w-none"
          : "m-auto w-[calc(100%-2rem)] max-w-lg rounded-card shadow-float",
        className,
      )}
    >
      <div className={cn("flex flex-col", fullScreen ? "h-full" : "max-h-[85dvh]")}>
        <div className={cn("flex items-center justify-between gap-4", hideTitle ? "sr-only" : "border-b border-border px-5 py-4")}>
          <h2 id={titleId} className="text-h3">
            {title}
          </h2>
          {showCloseButton && !hideTitle ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex size-11 items-center justify-center rounded-control hover:bg-bg-alt"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          ) : null}
        </div>
        <div className={cn("min-h-0 flex-1 overflow-y-auto", !fullScreen && "p-5")}>{children}</div>
      </div>
    </dialog>
  );
}
