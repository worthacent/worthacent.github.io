/**
 * Preset reasons for rejecting a submission or removing a review (D-079).
 * The submitter or reviewer reads the reason in their account, so presets are
 * plain and polite; a moderator can add details or write their own.
 */
export const SUBMISSION_REJECT_REASONS = [
  { value: "duplicate", label: "This offer is already listed on WorthACent." },
  { value: "unconfirmed", label: "We could not confirm this offer on the store's website." },
  { value: "link", label: "The link does not go to the store's own website." },
  { value: "expired", label: "The offer has ended or ends too soon to list." },
  { value: "details", label: "Important details are missing or unclear." },
  { value: "spam", label: "This looks like spam or advertising." },
  { value: "other", label: "Other reason (write it below)." },
] as const;

export const REVIEW_REJECT_REASONS = [
  { value: "experience", label: "Reviews must describe your own experience shopping with this store." },
  { value: "personal", label: "The review contains personal information." },
  { value: "language", label: "The review contains offensive or abusive language." },
  { value: "spam", label: "This looks like spam or advertising." },
  { value: "conflict", label: "The review appears to be written by someone involved with the store." },
  { value: "other", label: "Other reason (write it below)." },
] as const;

type Preset = { readonly value: string; readonly label: string };

/** The reason shown to the contributor: the preset sentence plus any details. */
export function composeReason(presets: readonly Preset[], preset: string, details: string): { ok: true; reason: string } | { ok: false; message: string } {
  const p = presets.find((x) => x.value === preset);
  const extra = details.trim().replace(/\s+/g, " ").slice(0, 1500);
  if (!p) return { ok: false, message: "Choose a reason." };
  if (p.value === "other") {
    if (extra.length < 10) return { ok: false, message: "Write the reason (at least 10 characters)." };
    return { ok: true, reason: extra };
  }
  return { ok: true, reason: extra ? `${p.label} ${extra}` : p.label };
}

/** The editable fields of a pending submission (the public form's names). */
export const COUPON_EDIT_FIELDS = ["offerUrl", "code", "discountType", "title", "expiresAt", "description", "minSpend", "restrictions", "products", "evidence"] as const;
export const DEAL_EDIT_FIELDS = ["title", "reasons", "link", "productName", "introduction", "discountType", "originalPrice", "salePrice", "promoCode", "startsAt", "expiresAt", "details", "labels", "customLabels"] as const;
