"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { submitCouponAction, submitDealAction, submitReviewAction } from "@/features/community/actions";
import { IDLE, type FormState } from "@/features/accounts/form-state";
import {
  COUPON_TITLE_MAX,
  DEAL_TITLE_MAX,
  DISCOUNT_TYPE_OPTIONS,
  PRODUCT_NAME_MAX,
  REVIEW_BODY_MAX,
  REVIEW_BODY_MIN,
  REVIEW_TITLE_MAX,
  SUGGESTED_DEAL_LABELS,
} from "@/features/submissions/schemas";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Checkbox, FormField, Select } from "@/components/ui/form";
import { FormMessage, SubmitButton, TextField, useFocusOnResult, useFormRefs } from "@/components/account/form-kit";

export type StoreOption = { name: string; slug: string; domain?: string };

const DISCLAIMER =
  "Please only submit publicly available coupon codes and offers, not private or internal company codes. When in doubt, ask the merchant for permission first. Everything you submit is checked by a moderator. Your display name is shown with what is published.";

function val(state: FormState, key: string, fallback = ""): string {
  const v = state.values?.[key];
  return typeof v === "string" ? v : fallback;
}

function StoreSelect({ stores, state, selected, onChange }: { stores: StoreOption[]; state: FormState; selected?: string; onChange?: (slug: string) => void }) {
  const value = val(state, "store", selected ?? "");
  return (
    <FormField id="f-store" label="Store" required error={state.fieldErrors?.store}>
      {(a11y) => (
        <Select key={`store-${state.status}-${value}`} {...a11y} name="store" defaultValue={value} onChange={(e) => onChange?.(e.target.value)}>
          <option value="">Choose a store…</option>
          {stores.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name}
            </option>
          ))}
        </Select>
      )}
    </FormField>
  );
}

function DiscountSelect({ state }: { state: FormState }) {
  const value = val(state, "discountType");
  return (
    <FormField id="f-discountType" label="Discount type" required error={state.fieldErrors?.discountType}>
      {(a11y) => (
        <Select key={`dt-${state.status}-${value}`} {...a11y} name="discountType" defaultValue={value}>
          <option value="">Choose a discount type…</option>
          {DISCOUNT_TYPE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      )}
    </FormField>
  );
}

function Success({ state, again, historyHref, historyLabel }: { state: FormState; again: () => void; historyHref: string; historyLabel: string }) {
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="success" title="Submitted" live>
        {state.message}
      </Alert>
      <div className="flex flex-wrap gap-3">
        <ButtonLink href={historyHref} variant="outline">{historyLabel}</ButtonLink>
        <button type="button" onClick={again} className="inline-flex min-h-11 items-center text-sm font-medium text-brand-700 underline underline-offset-2">
          Submit another
        </button>
      </div>
    </div>
  );
}

export function CouponSubmitForm({ stores, selected }: { stores: StoreOption[]; selected?: string }) {
  const [round, setRound] = useState(0);
  return <CouponForm key={round} stores={stores} selected={selected} again={() => setRound((r) => r + 1)} />;
}

function CouponForm({ stores, selected, again }: { stores: StoreOption[]; selected?: string; again: () => void }) {
  const [state, action] = useActionState(submitCouponAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  const [store, setStore] = useState(selected ?? "");
  useFocusOnResult(state, formRef, messageRef);
  if (state.status === "success") return <Success state={state} again={again} historyHref="/account/coupons/" historyLabel="See my coupons" />;
  const domain = stores.find((s) => s.slug === (val(state, "store") || store))?.domain;
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
      <FormMessage state={state} messageRef={messageRef} />
      <StoreSelect stores={stores} state={state} selected={selected} onChange={setStore} />
      <TextField name="offerUrl" type="url" inputMode="url" label="Offer link" required state={state} defaultValue={val(state, "offerUrl")} placeholder={domain ? `https://${domain}/…` : "https://"} hint={domain ? `A page on ${domain} where the offer is shown.` : "A page on the store's website where the offer is shown."} spellCheck={false} />
      <TextField name="code" label="Coupon code" hint="Leave empty if no code is needed." state={state} defaultValue={val(state, "code")} autoCapitalize="characters" spellCheck={false} maxLength={64} />
      <DiscountSelect state={state} />
      <TextField name="title" label="Coupon title" required multiline rows={2} maxLength={COUPON_TITLE_MAX} hint={`A short, factual description, e.g. "20% off sitewide". Up to ${COUPON_TITLE_MAX} characters.`} state={state} defaultValue={val(state, "title")} />
      <TextField name="expiresAt" type="date" label="Expiration date" hint="If the store states one." state={state} defaultValue={val(state, "expiresAt")} />
      <details className="rounded-card border border-border p-4">
        <summary className="min-h-6 cursor-pointer text-sm font-medium text-brand-700">More details (optional)</summary>
        <div className="mt-4 flex flex-col gap-5">
          <TextField name="minSpend" inputMode="decimal" label="Minimum order ($)" state={state} defaultValue={val(state, "minSpend")} placeholder="0.00" />
          <TextField name="description" label="Description" multiline rows={3} maxLength={1000} state={state} defaultValue={val(state, "description")} />
          <TextField name="restrictions" label="Restrictions" hint="Exclusions, new customers only, and so on." multiline rows={2} maxLength={1000} state={state} defaultValue={val(state, "restrictions")} />
          <TextField name="products" label="Applicable products" multiline rows={2} maxLength={500} state={state} defaultValue={val(state, "products")} />
          <TextField name="evidence" label="How do you know it works?" hint="For the moderator, e.g. where you saw it. Not shown publicly." multiline rows={2} maxLength={1000} state={state} defaultValue={val(state, "evidence")} />
        </div>
      </details>
      <p className="border-t border-border pt-4 text-sm text-muted-strong">{DISCLAIMER}</p>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Submitting…">Submit coupon</SubmitButton>
        <ButtonLink href="/account/coupons/" variant="outline" size="lg">Cancel</ButtonLink>
      </div>
    </form>
  );
}

export function DealSubmitForm({ stores, selected }: { stores: StoreOption[]; selected?: string }) {
  const [round, setRound] = useState(0);
  return <DealForm key={round} stores={stores} selected={selected} again={() => setRound((r) => r + 1)} />;
}

function DealForm({ stores, selected, again }: { stores: StoreOption[]; selected?: string; again: () => void }) {
  const [state, action] = useActionState(submitDealAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  if (state.status === "success") return <Success state={state} again={again} historyHref="/account/deals/" historyLabel="See my deals" />;
  const picked = new Set(Array.isArray(state.values?.labels) ? state.values.labels : []);
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
      <FormMessage state={state} messageRef={messageRef} />
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-1 text-h3">The essentials</legend>
        <StoreSelect stores={stores} state={state} selected={selected} />
        <TextField name="title" label="Title of your deal" required maxLength={DEAL_TITLE_MAX} state={state} defaultValue={val(state, "title")} />
        <TextField name="reasons" label="Reasons to recommend" required multiline rows={3} maxLength={2000} state={state} defaultValue={val(state, "reasons")} />
        <TextField name="link" type="url" inputMode="url" label="Link" hint="The product page on the store's website." required state={state} defaultValue={val(state, "link")} spellCheck={false} />
        <TextField name="productName" label="Product name" required maxLength={PRODUCT_NAME_MAX} hint={`Less than ${PRODUCT_NAME_MAX} characters.`} state={state} defaultValue={val(state, "productName")} />
        <TextField name="introduction" label="Product introduction" required multiline rows={3} maxLength={2000} state={state} defaultValue={val(state, "introduction")} />
        <p className="text-sm text-muted-strong">Product photos can be added once image uploads are available.</p>
      </fieldset>
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-1 text-h3">The details</legend>
        <DiscountSelect state={state} />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField name="originalPrice" inputMode="decimal" label="Original price ($)" state={state} defaultValue={val(state, "originalPrice")} placeholder="0.00" />
          <TextField name="salePrice" inputMode="decimal" label="Sale price ($)" required state={state} defaultValue={val(state, "salePrice")} placeholder="0.00" />
        </div>
        <TextField name="promoCode" label="Promo code" state={state} defaultValue={val(state, "promoCode")} autoCapitalize="characters" spellCheck={false} maxLength={64} />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField name="startsAt" type="date" label="Deal starts" state={state} defaultValue={val(state, "startsAt")} />
          <TextField name="expiresAt" type="date" label="Deal expires" state={state} defaultValue={val(state, "expiresAt")} />
        </div>
        <TextField name="details" label="More details" hint={`e.g. "Free shipping on orders over $50".`} maxLength={500} state={state} defaultValue={val(state, "details")} />
        <fieldset aria-describedby={state.fieldErrors?.labels ? "labels-error" : "labels-hint"}>
          <legend className="text-sm font-medium text-heading">
            Labels<span className="text-danger" aria-hidden="true"> *</span>
            <span className="sr-only"> (required, choose at least one)</span>
          </legend>
          <p id="labels-hint" className="text-sm text-muted">Suggest at least one. “Hot” and “Editor’s Pick” are chosen by WorthACent staff.</p>
          <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
            {SUGGESTED_DEAL_LABELS.map((l) => (
              <Checkbox key={`${l}-${state.status}`} name="labels" value={l} label={l} defaultChecked={picked.has(l)} />
            ))}
          </div>
          {state.fieldErrors?.labels ? (
            <p id="labels-error" className="text-sm font-medium text-danger-fg">
              {state.fieldErrors.labels}
            </p>
          ) : null}
        </fieldset>
        <TextField name="customLabels" label="Your own labels" hint="Up to 2, separated by commas." state={state} defaultValue={val(state, "customLabels")} maxLength={200} />
      </fieldset>
      <p className="border-t border-border pt-4 text-sm text-muted-strong">{DISCLAIMER}</p>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Submitting…">Submit deal</SubmitButton>
        <ButtonLink href="/account/deals/" variant="outline" size="lg">Cancel</ButtonLink>
      </div>
    </form>
  );
}

export function ReviewForm({ stores, selected, existing }: { stores: StoreOption[]; selected?: string; existing?: { rating: number; title: string; body: string; status: string } }) {
  const [state, action] = useActionState(submitReviewAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  if (state.status === "success") {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success" title="Review sent" live>
          {state.message}
        </Alert>
        <ButtonLink href="/account/reviews/" variant="outline">See my reviews</ButtonLink>
      </div>
    );
  }
  const rating = val(state, "rating", existing ? String(existing.rating) : "");
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
      <FormMessage state={state} messageRef={messageRef} />
      {existing ? (
        <Alert tone="info" title="You already reviewed this store">
          Saving changes sends your review back for moderation{existing.status === "approved" ? ", and it is hidden until it is approved again" : ""}.
        </Alert>
      ) : null}
      {selected && existing ? <input type="hidden" name="store" value={selected} /> : <StoreSelect stores={stores} state={state} selected={selected} />}
      <fieldset aria-describedby={state.fieldErrors?.rating ? "rating-error" : undefined}>
        <legend className="text-sm font-medium text-heading">
          Your rating<span className="text-danger" aria-hidden="true"> *</span>
          <span className="sr-only"> (required)</span>
        </legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={`${n}-${state.status}`} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-border-control px-3 text-sm has-checked:border-brand-700 has-checked:bg-brand-50">
              <input type="radio" name="rating" value={n} defaultChecked={rating === String(n)} className="size-4 accent-brand-700" />
              {n} {n === 1 ? "star" : "stars"}
            </label>
          ))}
        </div>
        {state.fieldErrors?.rating ? (
          <p id="rating-error" className="mt-1 text-sm font-medium text-danger-fg">
            {state.fieldErrors.rating}
          </p>
        ) : null}
      </fieldset>
      <TextField name="title" label="Review title" required maxLength={REVIEW_TITLE_MAX} state={state} defaultValue={val(state, "title", existing?.title)} />
      <TextField name="body" label="Your review" required multiline rows={6} maxLength={REVIEW_BODY_MAX} hint={`At least ${REVIEW_BODY_MIN} characters. Describe your own experience with the store.`} state={state} defaultValue={val(state, "body", existing?.body)} />
      <p className="border-t border-border pt-4 text-sm text-muted-strong">
        Reviews appear under your display name after a moderator approves them. Do not include personal information or order numbers.
      </p>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Sending…">{existing ? "Save changes" : "Submit review"}</SubmitButton>
        <ButtonLink href={selected ? `/store/${selected}/` : "/account/reviews/"} variant="outline" size="lg">Cancel</ButtonLink>
      </div>
      <p className="text-sm">
        <Link href="/account/reviews/" className="font-medium text-brand-700 underline underline-offset-2">My reviews</Link>
      </p>
    </form>
  );
}
