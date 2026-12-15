"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { cn } from "@/components/ui/cn";

type Vote = "worked" | "failed";
type Status = { kind: "idle" } | { kind: "sending"; vote: Vote } | { kind: "saved"; vote: Vote } | { kind: "error"; message: string };

/**
 * "Did this code work?" (§12, D-017). One answer per visitor per code; a new
 * click changes it. Answers are shopper feedback: they never change a code's
 * verification status. `preview` (development preview only) saves nothing.
 */
export function VoteButtons({ offerId, preview = false }: { offerId: string; preview?: boolean }) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const current = status.kind === "saved" || status.kind === "sending" ? status.vote : undefined;

  const send = async (vote: Vote) => {
    if (preview) {
      setStatus({ kind: "saved", vote });
      return;
    }
    setStatus({ kind: "sending", vote });
    try {
      const res = await fetch(`/api/offers/${offerId}/vote/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vote }),
      });
      if (res.ok) setStatus({ kind: "saved", vote });
      else if (res.status === 429) setStatus({ kind: "error", message: "Too many answers in a short time. Please try again later." });
      else if (res.status === 404) setStatus({ kind: "error", message: "This offer is no longer available, so your answer was not saved." });
      else setStatus({ kind: "error", message: "Your answer could not be saved. Please try again." });
    } catch {
      setStatus({ kind: "error", message: "Your answer could not be saved. Check your connection and try again." });
    }
  };

  const btn = (vote: Vote) =>
    cn(
      "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-control border text-sm font-medium transition-colors",
      current === vote
        ? vote === "worked"
          ? "border-brand-700 bg-success-bg text-success-fg"
          : "border-danger bg-danger-bg text-danger-fg"
        : "border-border-control bg-white text-heading hover:bg-bg-alt",
    );

  return (
    <div role="group" aria-labelledby={`vote-${offerId}`} className="rounded-card border border-border p-4">
      <p id={`vote-${offerId}`} className="text-sm font-semibold text-heading">
        Did this code work?
      </p>
      <div className="mt-3 flex gap-3">
        <button type="button" className={btn("failed")} aria-pressed={current === "failed"} disabled={status.kind === "sending"} onClick={() => send("failed")}>
          <ThumbsDown aria-hidden="true" className="size-4" /> No
        </button>
        <button type="button" className={btn("worked")} aria-pressed={current === "worked"} disabled={status.kind === "sending"} onClick={() => send("worked")}>
          <ThumbsUp aria-hidden="true" className="size-4" /> Yes
        </button>
      </div>
      <p role="status" className="mt-2 min-h-5 text-sm text-muted-strong">
        {status.kind === "saved"
          ? `${preview ? "Preview: not saved. " : ""}Thanks. You answered "${status.vote === "worked" ? "Yes" : "No"}". You can change your answer. Shopper answers are shown as feedback, not as verification.`
          : status.kind === "error"
            ? status.message
            : status.kind === "sending"
              ? "Saving your answer…"
              : ""}
      </p>
    </div>
  );
}
