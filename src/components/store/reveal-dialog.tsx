"use client";

import { Check, Copy, ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { RevealOffer } from "@/features/store-page/types";
import { restrictionLine } from "@/features/home/labels";
import { formatDate } from "@/lib/format";
import { buttonClasses } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { MerchantLogo } from "@/components/ui/merchant-logo";
import { VerificationBadge } from "@/components/ui/verification-badge";
import { OfferConditions } from "./offer-card";
import { VoteButtons } from "./vote-buttons";

type CopyState = "idle" | "copied" | "failed";

/**
 * Coupon reveal modal (§12). Opens on the reveal URL (`?offer=`): in the new
 * tab of the two-tab flow, or in this tab when a popup was blocked. The code
 * is copied ONLY when the visitor clicks Copy; if the Clipboard API fails, the
 * code is selected for manual copying. Closing returns to the clean store URL.
 */
export function RevealDialog({
  offer,
  store,
  closeHref,
  preview = false,
}: {
  offer: RevealOffer;
  store: { name: string; logoUrl?: string; domain?: string };
  closeHref: string;
  preview?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [copy, setCopy] = useState<CopyState>("idle");
  const codeRef = useRef<HTMLInputElement>(null);
  const copyRef = useRef<HTMLButtonElement>(null);

  const close = () => {
    setOpen(false);
    router.replace(closeHref, { scroll: false });
  };

  const selectCode = () => {
    codeRef.current?.focus();
    codeRef.current?.select();
  };

  const onCopy = async () => {
    if (!offer.code) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(offer.code);
      setCopy("copied");
    } catch {
      setCopy("failed");
      selectCode();
    }
  };

  const restriction = restrictionLine(offer);

  return (
    <Dialog open={open} onClose={close} title={offer.title} initialFocusRef={offer.code ? copyRef : undefined} className="max-w-xl">
      <div className="space-y-5" data-reveal-offer={offer.offerId}>
        <div className="flex items-center gap-3">
          <MerchantLogo name={store.name} src={store.logoUrl} size={48} />
          <div className="min-w-0">
            <p className="truncate font-medium text-heading">{store.name}</p>
            <p className="text-2xl font-extrabold tracking-tight text-brand-700">{offer.headline}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <VerificationBadge state={offer.state} />
          {offer.expiresAt ? <span className="text-sm text-muted-strong">Expires {formatDate(new Date(offer.expiresAt))}</span> : null}
        </div>

        {offer.code ? (
          <div>
            <label htmlFor={`code-${offer.offerId}`} className="text-sm font-medium text-heading">
              Coupon code
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id={`code-${offer.offerId}`}
                ref={codeRef}
                readOnly
                value={offer.code}
                onFocus={(e) => e.currentTarget.select()}
                className="h-12 min-w-0 flex-1 rounded-control border-2 border-dashed border-brand-700 bg-brand-50 px-3 text-center font-mono text-lg font-bold tracking-wider text-heading"
                data-coupon-code=""
              />
              <button ref={copyRef} type="button" onClick={onCopy} className={buttonClasses("primary", "lg", "shrink-0")}>
                {copy === "copied" ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
                {copy === "copied" ? "Copied" : "Copy"}
              </button>
            </div>
            <p role="status" aria-live="polite" className="mt-2 min-h-5 text-sm">
              {copy === "copied" ? (
                <span className="font-medium text-success-fg">Code copied to clipboard.</span>
              ) : copy === "failed" ? (
                <span className="text-danger-fg">Copying did not work in this browser. The code is selected: press Ctrl+C (⌘C on a Mac) to copy it.</span>
              ) : null}
            </p>
          </div>
        ) : (
          <p className="rounded-card bg-bg-alt p-3 text-sm text-heading">No code is needed for this offer. Use Shop at {store.name} to open it.</p>
        )}

        {restriction ? <p className="text-sm text-muted-strong">{restriction}</p> : null}
        <OfferConditions offer={offer} />

        {offer.code ? <VoteButtons offerId={offer.offerId} preview={preview} /> : null}

        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <a href={offer.shopHref} target="_blank" rel="nofollow sponsored noopener" className={buttonClasses("primary", "lg", "flex-1")} data-shop-link="">
            Shop at {store.name} <ExternalLink aria-hidden="true" className="size-4" />
          </a>
          <button type="button" onClick={close} className={buttonClasses("secondary", "lg", "sm:w-32")}>
            Close
          </button>
        </div>
      </div>
    </Dialog>
  );
}
