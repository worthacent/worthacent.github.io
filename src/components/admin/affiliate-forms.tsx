"use client";

import { useState } from "react";
import { saveAffiliateLinkAction, setAffiliateLinkActiveAction } from "@/features/admin/affiliates/actions";
import { FormMessage, PasswordField, SubmitButton } from "@/components/account/form-kit";
import { ButtonLink } from "@/components/ui/button";
import { Radio } from "@/components/ui/form";
import { Hidden, Section, SelectField, Text, Toggle, pick, useEditor, type Option, type Values } from "./catalog-forms";

/**
 * Affiliate link editor (Phase 8C, D-079). The destination is a base link
 * plus tracking parameters (one name=value per line), joined on the server.
 * Creating a link, or changing its destination, needs the password again.
 */
export function AffiliateLinkForm({ initial, stores, merchantNote }: { initial: Values; stores: Option[]; merchantNote: string }) {
  const { state, run, formRef, messageRef } = useEditor(saveAffiliateLinkAction);
  const editing = Boolean(initial.id);
  // Uncontrolled radios (see DecisionChoice in moderation-forms.tsx): React's
  // post-action form reset returns them to the scope the server echoed back.
  const echoedScope = pick(state, initial, "scope") || "store";
  const [scope, setScope] = useState(echoedScope);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="affiliate-form">
      <FormMessage state={state} messageRef={messageRef} />
      <Hidden initial={initial} />
      {editing ? null : (
        <Section title="Where the link is used" description="Fixed once the link is created.">
          <SelectField name="store" label="Store" required placeholder="Choose a store" options={stores} state={state} initial={initial} />
          <fieldset>
            <legend className="text-sm font-medium text-heading">
              Scope<span className="text-danger" aria-hidden="true"> *</span>
              <span className="sr-only"> (required)</span>
            </legend>
            <div className="mt-1 grid gap-x-4 sm:grid-cols-3">
              <Radio key={`store-${echoedScope}`} name="scope" value="store" defaultChecked={echoedScope === "store"} onChange={() => setScope("store")} label="Whole store" hint="Store page and offers without their own link." />
              <Radio key={`coupon-${echoedScope}`} name="scope" value="coupon" defaultChecked={echoedScope === "coupon"} onChange={() => setScope("coupon")} label="One coupon" />
              <Radio key={`deal-${echoedScope}`} name="scope" value="deal" defaultChecked={echoedScope === "deal"} onChange={() => setScope("deal")} label="One deal" />
            </div>
          </fieldset>
          {scope !== "store" ? (
            <Text name="offer" label={scope === "coupon" ? "Coupon offer ID" : "Deal ID"} required hint="Shown on the coupon's or deal's admin page." spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
          ) : null}
        </Section>
      )}
      <Section title="Destination" description={merchantNote}>
        <Text name="network" label="Network or program" required maxLength={60} hint="A label for staff, e.g. the affiliate network's name or “Merchant referral program”." state={state} initial={initial} />
        <Text name="base_url" type="url" inputMode="url" label="Link" required hint="https only. The server never opens this link." spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        <Text name="params" label="Tracking parameters" multiline rows={3} hint="Optional. One name=value per line, added to the link (e.g. utm_source=worthacent)." spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        <Text name="campaign" label="Campaign" maxLength={120} hint="Optional, for staff." state={state} initial={initial} />
        <Text name="notes" label="Notes" multiline rows={2} maxLength={1000} hint="Optional, for staff. Never shown on the site." state={state} initial={initial} />
        <Toggle name="active" label="Active" hint="Only one link per scope is active; activating this one deactivates the others." state={state} initial={initial} />
      </Section>
      <Section title="Confirm" description={editing ? "Needed only when the link or its tracking parameters change." : "Adding a destination needs your password again."}>
        <PasswordField name="password" label="Your password" autoComplete="current-password" required={!editing} state={state} />
      </Section>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Saving…">{editing ? "Save changes" : "Create link"}</SubmitButton>
        <ButtonLink href="/admin/affiliate-links/" variant="outline" size="lg">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}

export function AffiliateActiveForm({ id, updatedAt, active }: { id: string; updatedAt: string; active: boolean }) {
  const { state, run, formRef, messageRef } = useEditor(setAffiliateLinkActiveAction);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-3" data-testid="affiliate-toggle">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="updated_at" value={updatedAt} />
      <input type="hidden" name="active" value={active ? "" : "true"} />
      <div>
        <SubmitButton variant={active ? "outline" : "primary"} pendingLabel="Saving…">
          {active ? "Deactivate" : "Activate"}
        </SubmitButton>
      </div>
    </form>
  );
}
