"use client";

import { useState } from "react";
import { decideReviewAction, decideSubmissionAction } from "@/features/admin/moderation/actions";
import { REVIEW_REJECT_REASONS, SUBMISSION_REJECT_REASONS } from "@/features/admin/moderation/reasons";
import { DISCOUNT_TYPE_OPTIONS, SUGGESTED_DEAL_LABELS } from "@/features/submissions/schemas";
import type { FormState } from "@/features/accounts/form-state";
import { FormMessage, SubmitButton } from "@/components/account/form-kit";
import { Alert } from "@/components/ui/alert";
import { Radio } from "@/components/ui/form";
import { CheckboxGroup, Section, SelectField, Text, pick, useEditor, type Option, type Values } from "./catalog-forms";

/**
 * Moderation forms in the admin shell (Phase 8C, D-079). A pending coupon or
 * deal can be corrected before it is approved; the server checks the values
 * with the public submission rules and keeps the original values in the
 * audit log. Rejections and removals need a reason the contributor can read.
 */

const DISCOUNTS: Option[] = DISCOUNT_TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }));
const LABELS: Option[] = SUGGESTED_DEAL_LABELS.map((l) => ({ value: l, label: l }));

/**
 * Uncontrolled on purpose: React resets a form after its action returns, which
 * puts radios back to their defaultChecked. The default is the decision the
 * server echoed back (re-keyed when it changes), so a reset lands on the
 * choice the moderator made instead of silently switching it.
 */
function DecisionChoice({ name, options, value, onChange }: { name: string; options: { value: string; label: string; hint?: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-heading">
        Decision<span className="text-danger" aria-hidden="true"> *</span>
        <span className="sr-only"> (required)</span>
      </legend>
      <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
        {options.map((o) => (
          <Radio key={`${o.value}-${value}`} name={name} value={o.value} defaultChecked={value === o.value} onChange={() => onChange(o.value)} label={o.label} hint={o.hint} />
        ))}
      </div>
    </fieldset>
  );
}

function ReasonFields({ presets, state, initial, audience }: { presets: readonly { value: string; label: string }[]; state: FormState; initial: Values; audience: string }) {
  return (
    <>
      <SelectField name="reason_preset" label="Reason" required placeholder="Choose a reason" options={presets.map((p) => ({ value: p.value, label: p.label }))} state={state} initial={initial} hint={`Shown to the ${audience} in their account.`} />
      <Text name="reason" label="Details" multiline rows={3} maxLength={1500} hint="Optional, unless you chose Other. Be specific and polite; do not include personal data." state={state} initial={initial} />
    </>
  );
}

export function SubmissionDecisionForm({ id, type, initial }: { id: string; type: "coupon" | "deal"; initial: Values }) {
  const { state, run, formRef, messageRef } = useEditor(decideSubmissionAction);
  const echoed = pick(state, initial, "decision") || "approve";
  const [decision, setDecision] = useState(echoed);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="submission-decision">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="id" value={id} />
      <Section title={type === "deal" ? "Deal details" : "Coupon details"} description="Correct mistakes before approving. The submitter's original values stay in the history.">
        <Text name="title" label="Title" required maxLength={type === "deal" ? 150 : 100} state={state} initial={initial} />
        {type === "coupon" ? (
          <>
            <Text name="code" label="Code" hint="Leave empty for an offer without a code." maxLength={64} spellCheck={false} autoCapitalize="characters" state={state} initial={initial} />
            <SelectField name="discountType" label="Discount type" required options={DISCOUNTS} state={state} initial={initial} />
            <Text name="offerUrl" type="url" inputMode="url" label="Offer link" required hint="Must be on the store's own website." spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
            <Text name="expiresAt" type="date" label="Expires" hint="Optional." state={state} initial={initial} />
            <Text name="minSpend" label="Minimum order (USD)" inputMode="decimal" hint="Optional, e.g. 50." state={state} initial={initial} />
            <Text name="description" label="Description" multiline rows={3} maxLength={1000} state={state} initial={initial} />
            <Text name="restrictions" label="Restrictions" multiline rows={2} maxLength={1000} state={state} initial={initial} />
            <Text name="products" label="Applies to" maxLength={500} state={state} initial={initial} />
            <Text name="evidence" label="Evidence from the submitter" multiline rows={2} maxLength={1000} state={state} initial={initial} />
          </>
        ) : (
          <>
            <Text name="productName" label="Product" required maxLength={100} state={state} initial={initial} />
            <Text name="link" type="url" inputMode="url" label="Link" required hint="Must be on the store's own website." spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
            <Text name="salePrice" label="Sale price (USD)" required inputMode="decimal" state={state} initial={initial} />
            <Text name="originalPrice" label="Original price (USD)" inputMode="decimal" state={state} initial={initial} />
            <SelectField name="discountType" label="Discount type" required options={DISCOUNTS} state={state} initial={initial} />
            <Text name="promoCode" label="Promo code" hint="Shown as suggested by the submitter, not verified." maxLength={64} spellCheck={false} state={state} initial={initial} />
            <Text name="startsAt" type="date" label="Starts" state={state} initial={initial} />
            <Text name="expiresAt" type="date" label="Expires" state={state} initial={initial} />
            <Text name="reasons" label="Why it is a good deal" required multiline rows={3} maxLength={2000} state={state} initial={initial} />
            <Text name="introduction" label="Introduction" required multiline rows={3} maxLength={2000} state={state} initial={initial} />
            <Text name="details" label="More details" multiline rows={2} maxLength={500} state={state} initial={initial} />
            <CheckboxGroup name="labels" legend="Labels" options={LABELS} state={state} initial={initial} hint="Staff labels (Hot, Editor's Pick) are set on the deal after it is published." />
            <Text name="customLabels" label="Other labels" hint="Up to 2, separated by commas." maxLength={200} state={state} initial={initial} />
          </>
        )}
      </Section>
      <Section title="Decision">
        <DecisionChoice
          name="decision"
          value={echoed}
          onChange={setDecision}
          options={[
            { value: "approve", label: "Approve and publish", hint: type === "coupon" ? "Published as not yet verified." : "Published on the deals pages." },
            { value: "reject", label: "Reject", hint: "Not published; the submitter sees the reason." },
          ]}
        />
        {decision === "reject" ? <ReasonFields presets={SUBMISSION_REJECT_REASONS} state={state} initial={initial} audience="submitter" /> : null}
      </Section>
      <div>
        <SubmitButton variant={decision === "reject" ? "danger" : "primary"} pendingLabel="Saving…">
          {decision === "reject" ? "Reject submission" : "Approve and publish"}
        </SubmitButton>
      </div>
    </form>
  );
}

export function ReviewDecisionForm({ id, status, openReports }: { id: string; status: string; openReports: number }) {
  const { state, run, formRef, messageRef } = useEditor(decideReviewAction);
  const options =
    status === "pending"
      ? [
          { value: "approve", label: "Approve and publish" },
          { value: "reject", label: "Reject", hint: "The reviewer sees the reason." },
        ]
      : status === "approved"
        ? [
            { value: "remove", label: "Remove from the site", hint: "For reviews that break the review rules. The reviewer sees the reason." },
            ...(openReports > 0 ? [{ value: "dismiss_reports", label: `Keep it and dismiss ${openReports === 1 ? "the report" : `${openReports} reports`}` }] : []),
          ]
        : [];
  const echoed = pick(state, {}, "decision") || (options[0]?.value ?? "");
  const [decision, setDecision] = useState(echoed);
  if (!options.length) return <Alert tone="info">This review was {status}. No further decision is needed.</Alert>;
  const needsReason = decision === "reject" || decision === "remove";
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="review-decision">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="id" value={id} />
      <DecisionChoice name="decision" value={echoed} onChange={setDecision} options={options} />
      {needsReason ? <ReasonFields presets={REVIEW_REJECT_REASONS} state={state} initial={{}} audience="reviewer" /> : null}
      <div>
        <SubmitButton variant={needsReason ? "danger" : "primary"} pendingLabel="Saving…">
          {decision === "approve" ? "Approve and publish" : decision === "reject" ? "Reject review" : decision === "remove" ? "Remove review" : "Dismiss reports"}
        </SubmitButton>
      </div>
    </form>
  );
}
