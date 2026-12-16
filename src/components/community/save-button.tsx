"use client";

import { Bookmark, BookmarkCheck } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { createContext, use, useEffect, useState } from "react";
import { toggleSavedAction } from "@/features/community/actions";
import { hasSignedInHint } from "@/features/accounts/hint-cookie";
import { cn } from "@/components/ui/cn";

/**
 * Save buttons (D-071). Development previews show fictional records, so they
 * turn community actions off with <CommunityActions enabled={false}>.
 */
const CommunityContext = createContext(true);
export function CommunityActions({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  return <CommunityContext value={enabled}>{children}</CommunityContext>;
}
export function useCommunityActions(): boolean {
  return use(CommunityContext);
}

type Kind = "coupon" | "deal" | "store";

/** One request per page for every Save button rendered in the same tick. */
let queue: { key: string; resolve: (saved: boolean) => void }[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
function lookup(key: string): Promise<boolean> {
  return new Promise((resolve) => {
    queue.push({ key, resolve });
    timer ??= setTimeout(async () => {
      const batch = queue;
      queue = [];
      timer = undefined;
      let saved = new Set<string>();
      try {
        const items = [...new Set(batch.map((b) => b.key))].slice(0, 100).join(",");
        const r = await fetch(`/api/account/saved/?items=${encodeURIComponent(items)}`, { cache: "no-store", credentials: "same-origin" });
        if (r.ok) saved = new Set(((await r.json()) as { saved?: string[] }).saved ?? []);
      } catch {
        /* treated as not saved */
      }
      for (const b of batch) b.resolve(saved.has(b.key));
    }, 0);
  });
}

export function SaveButton({ kind, id, label, className, compact = false }: { kind: Kind; id: string; label: string; className?: string; compact?: boolean }) {
  const enabled = useCommunityActions();
  const router = useRouter();
  const pathname = usePathname();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();

  useEffect(() => {
    if (!enabled || !hasSignedInHint(document.cookie)) return;
    let live = true;
    void lookup(`${kind}:${id}`).then((s) => {
      if (live) setSaved(s);
    });
    return () => {
      live = false;
    };
  }, [enabled, kind, id]);

  if (!enabled) return null;
  const Icon = saved ? BookmarkCheck : Bookmark;
  return (
    <span className={cn("inline-flex flex-col", className)}>
      <button
        type="button"
        aria-pressed={saved}
        aria-label={`${saved ? "Saved" : "Save"}: ${label}`}
        disabled={busy}
        onClick={async () => {
          setMessage(undefined);
          if (!hasSignedInHint(document.cookie)) {
            router.push(`/login/?next=${encodeURIComponent(pathname)}`);
            return;
          }
          setBusy(true);
          const r = await toggleSavedAction(kind, id, !saved);
          setBusy(false);
          if (r.signIn) router.push(`/login/?next=${encodeURIComponent(pathname)}`);
          else {
            setSaved(r.saved);
            if (r.error) setMessage(r.error);
          }
        }}
        className={cn(
          "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-control border px-3 text-sm font-medium transition-colors disabled:opacity-60",
          saved ? "border-brand-700 bg-brand-50 text-brand-900" : "border-border-control bg-white text-heading hover:bg-bg-alt",
        )}
      >
        <Icon aria-hidden="true" className="size-4" />
        {compact ? <span className="sr-only sm:not-sr-only">{saved ? "Saved" : "Save"}</span> : saved ? "Saved" : "Save"}
      </button>
      <span aria-live="polite" className="text-xs text-danger-fg">
        {message}
      </span>
    </span>
  );
}
