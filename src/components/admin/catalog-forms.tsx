"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useActionState, useId, type ReactNode } from "react";
import { CATEGORY_ICONS } from "@/config/category-icons";
import { IDLE, type FormState } from "@/features/accounts/form-state";
import { mergeStoreAction, moveCategoryAction, saveCategoryAction, saveCouponAction, saveDealAction, saveStoreAction } from "@/features/admin/catalog/actions";
import { FormMessage, PasswordField, SubmitButton, TextField, useFocusOnResult, useFormRefs } from "@/components/account/form-kit";
import { ButtonLink } from "@/components/ui/button";
import { Checkbox, FormField, Radio, Select } from "@/components/ui/form";
import { CategoryIcon } from "./category-icon";
import { MediaPicker, type MediaOption } from "./media-picker";

/**
 * Catalog editors (Phase 8B, D-078). Field names are the import's column
 * names, so the server validates them with exactly the import's rules. Every
 * form posts the version it loaded (`updated_at`); a save over someone else's
 * newer change is refused instead of overwriting it.
 */

export type Values = Record<string, string | string[]>;
export type Option = { value: string; label: string; hint?: string };

const STATUS_OPTIONS: Option[] = [
  { value: "draft", label: "Draft", hint: "Not shown on the site." },
  { value: "published", label: "Published", hint: "Shown on the site." },
  { value: "disabled", label: "Disabled", hint: "Hidden; kept for history." },
];

export function pick(state: FormState, initial: Values, key: string): string {
  const v = state.status === "error" && state.values ? state.values[key] : initial[key];
  return typeof v === "string" ? v : "";
}
export function pickList(state: FormState, initial: Values, key: string): string[] {
  const v = state.status === "error" && state.values ? state.values[key] : initial[key];
  return Array.isArray(v) ? v : typeof v === "string" && v ? [v] : [];
}

export function Section({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <fieldset aria-labelledby={id} className="rounded-card border border-border bg-white p-4 sm:p-5">
      <legend className="sr-only">{title}</legend>
      <h2 id={id} aria-hidden="true" className="text-h3">
        {title}
      </h2>
      {description ? <p className="mt-1 text-sm text-muted-strong">{description}</p> : null}
      <div className="mt-4 flex flex-col gap-5">{children}</div>
    </fieldset>
  );
}

export function SelectField({ name, label, options, state, initial, hint, required, placeholder }: { name: string; label: string; options: Option[]; state: FormState; initial: Values; hint?: ReactNode; required?: boolean; placeholder?: string }) {
  const value = pick(state, initial, name);
  const id = `f-${name}-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <FormField id={id} label={label} hint={hint} error={state.fieldErrors?.[name]} required={required}>
      {(a11y) => (
        <Select key={`${name}-${state.status}-${value}`} {...a11y} name={name} defaultValue={value}>
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      )}
    </FormField>
  );
}

function StatusField({ state, initial }: { state: FormState; initial: Values }) {
  const value = pick(state, initial, "status") || "draft";
  const error = state.fieldErrors?.status;
  const errorId = useId();
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="text-sm font-medium text-heading">
        Status<span className="text-danger" aria-hidden="true"> *</span>
        <span className="sr-only"> (required)</span>
      </legend>
      <div className="mt-1 grid gap-x-4 sm:grid-cols-3">
        {STATUS_OPTIONS.map((o) => (
          <Radio key={`${o.value}-${state.status}-${value}`} name="status" value={o.value} defaultChecked={value === o.value} label={o.label} hint={o.hint} />
        ))}
      </div>
      {error ? (
        <p id={errorId} className="text-sm font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export function CheckboxGroup({ name, legend, options, state, initial, hint, columns = 2 }: { name: string; legend: string; options: Option[]; state: FormState; initial: Values; hint?: ReactNode; columns?: 1 | 2 | 3 }) {
  const selected = new Set(pickList(state, initial, name));
  const error = state.fieldErrors?.[name];
  const hintId = useId();
  const errorId = useId();
  const cols = columns === 3 ? "sm:grid-cols-2 xl:grid-cols-3" : columns === 2 ? "sm:grid-cols-2" : "";
  return (
    <fieldset aria-describedby={[hint ? hintId : "", error ? errorId : ""].filter(Boolean).join(" ") || undefined}>
      <legend className="text-sm font-medium text-heading">{legend}</legend>
      {hint ? (
        <p id={hintId} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {options.length ? (
        <div className={`mt-1 grid gap-x-4 ${cols}`}>
          {options.map((o) => (
            <Checkbox key={`${o.value}-${state.status}`} name={name} value={o.value} defaultChecked={selected.has(o.value)} label={o.label} hint={o.hint} />
          ))}
        </div>
      ) : (
        <p className="mt-1 text-sm text-muted-strong">None available yet.</p>
      )}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export function Toggle({ name, label, hint, state, initial }: { name: string; label: string; hint?: string; state: FormState; initial: Values }) {
  const on = pick(state, initial, name) === "true";
  return <Checkbox key={`${name}-${state.status}-${on}`} name={name} value="true" defaultChecked={on} label={label} hint={hint} />;
}

export function Text(props: { name: string; label: string; state: FormState; initial: Values; hint?: ReactNode; required?: boolean; multiline?: boolean; rows?: number; maxLength?: number; type?: string; inputMode?: "url" | "decimal" | "numeric"; placeholder?: string; spellCheck?: boolean; autoCapitalize?: string }) {
  const { initial, state, name, ...rest } = props;
  return <TextField {...rest} name={name} state={state} defaultValue={pick(state, initial, name)} />;
}

function SeoSection({ state, initial, kind }: { state: FormState; initial: Values; kind: string }) {
  return (
    <Section title="Search engines" description={`Optional. Empty fields use the ${kind} page's generated title and description.`}>
      <Text name="seo_title" label="SEO title" hint="Up to 70 characters." maxLength={70} state={state} initial={initial} />
      <Text name="seo_description" label="SEO description" hint="Up to 170 characters." multiline rows={2} maxLength={170} state={state} initial={initial} />
      <Toggle name="seo_noindex" label="Ask search engines not to index this page" state={state} initial={initial} />
    </Section>
  );
}

export function Hidden({ initial }: { initial: Values }) {
  return (
    <>
      {typeof initial.id === "string" && initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      {typeof initial.updated_at === "string" && initial.updated_at ? <input type="hidden" name="updated_at" value={initial.updated_at} /> : null}
    </>
  );
}

function Actions({ cancelHref, editing, noun }: { cancelHref: string; editing: boolean; noun: string }) {
  return (
    <div className="flex flex-wrap gap-3">
      <SubmitButton pendingLabel="Saving…">{editing ? "Save changes" : `Create ${noun}`}</SubmitButton>
      <ButtonLink href={cancelHref} variant="outline" size="lg">
        Cancel
      </ButtonLink>
    </div>
  );
}

export function useEditor(action: (prev: FormState, fd: FormData) => Promise<FormState>) {
  const [state, run] = useActionState(action, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  return { state, run, formRef, messageRef };
}

/* --------------------------------- stores --------------------------------- */

export function StoreForm({ initial, categories, logos }: { initial: Values; categories: Option[]; logos?: MediaOption[] }) {
  const { state, run, formRef, messageRef } = useEditor(saveStoreAction);
  const editing = Boolean(initial.id);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="store-form">
      <FormMessage state={state} messageRef={messageRef} />
      <Hidden initial={initial} />
      <Section title="Merchant">
        <Text name="name" label="Name" required maxLength={120} state={state} initial={initial} />
        <Text name="slug" label="Slug" hint="The address: /store/slug/. Leave empty to generate it from the name. Changing it on a published store redirects the old address." maxLength={100} spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        <Text name="website_url" type="url" inputMode="url" label="Website" required hint="https only. The domain is taken from it." spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        <Text name="aliases" label="Other names" hint="One per line, for search (e.g. a former name). Up to 30." multiline rows={3} state={state} initial={initial} />
        <Text name="description" label="Description" multiline rows={5} maxLength={5000} hint="Factual; no claims you cannot check." state={state} initial={initial} />
        <StatusField state={state} initial={initial} />
      </Section>
      <Section title="Categories">
        <CheckboxGroup name="category_slugs" legend="Categories" options={categories} state={state} initial={initial} hint="Up to 20." columns={3} />
      </Section>
      <Section title="Display">
        <Toggle name="featured_on_home" label="Featured on the homepage" hint="Leads the homepage store lists and the footer's popular stores." state={state} initial={initial} />
        <Text name="featured_order" label="Featured order" inputMode="numeric" hint="0 to 10000; lower comes first." state={state} initial={initial} />
        <Text
          name="logo_url"
          type="url"
          inputMode="url"
          label="Logo URL"
          hint="Only on an approved image host. No host is approved yet, so leave it empty. A logo chosen from the media library below takes priority."
          spellCheck={false}
          autoCapitalize="none"
          state={state}
          initial={initial}
        />
      </Section>
      {logos ? (
        <Section title="Logo" description="Without a published logo the store shows its initials, as today.">
          <MediaPicker name="logo_media" legend="Logo from the media library" options={logos} state={state} initial={initial} emptyHref="/admin/media/new/?kind=logo" />
        </Section>
      ) : null}
      <SeoSection state={state} initial={initial} kind="store" />
      <Actions cancelHref="/admin/stores/" editing={editing} noun="store" />
    </form>
  );
}

export function MergeStoreForm({ id, updatedAt, name, targets }: { id: string; updatedAt: string; name: string; targets: Option[] }) {
  const { state, run, formRef, messageRef } = useEditor(mergeStoreAction);
  const initial: Values = {};
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="merge-form">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="updated_at" value={updatedAt} />
      <SelectField name="target" label="Store that stays" options={targets} placeholder="Choose a store…" state={state} initial={initial} required hint={`${name} is disabled and its address redirects there.`} />
      <Text name="confirm" label="Type MERGE to confirm" required autoCapitalize="characters" spellCheck={false} state={state} initial={initial} />
      <PasswordField name="password" label="Your password" state={state} autoComplete="current-password" hint="Merging cannot be undone from the admin area." />
      <div>
        <SubmitButton variant="danger" pendingLabel="Merging…">
          Merge into the selected store
        </SubmitButton>
      </div>
    </form>
  );
}

/* ------------------------------- categories ------------------------------- */

const ICON_OPTIONS: Option[] = Object.entries(CATEGORY_ICONS).map(([value, label]) => ({ value, label }));

export function CategoryForm({ initial, parents, hasChildren }: { initial: Values; parents: Option[]; hasChildren: boolean }) {
  const { state, run, formRef, messageRef } = useEditor(saveCategoryAction);
  const editing = Boolean(initial.id);
  const icon = pick(state, initial, "icon");
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="category-form">
      <FormMessage state={state} messageRef={messageRef} />
      <Hidden initial={initial} />
      <Section title="Category">
        <Text name="name" label="Name" required maxLength={80} state={state} initial={initial} />
        <Text name="slug" label="Slug" hint="Leave empty to generate it from the name. Changing it on a published category redirects the old address." maxLength={100} spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        {hasChildren ? (
          <p className="text-sm text-muted-strong">This category has subcategories, so it stays a top-level category.</p>
        ) : (
          <SelectField name="parent" label="Parent category" options={parents} placeholder="None (top-level category)" state={state} initial={initial} hint="Two levels only: a subcategory belongs to a top-level category." />
        )}
        <Text name="description" label="Description" multiline rows={4} maxLength={2000} state={state} initial={initial} />
        <div className="flex items-end gap-3">
          <SelectField name="icon" label="Icon" options={ICON_OPTIONS} placeholder="No icon" state={state} initial={initial} hint="From the design system's icon set." />
          <span className="mb-1 flex size-11 shrink-0 items-center justify-center rounded-control border border-border bg-bg-alt text-brand-700" aria-hidden="true">
            <CategoryIcon name={icon} className="size-5" />
          </span>
        </div>
        <Text name="order" label="Display order" inputMode="numeric" hint="0 to 10000; lower comes first. The list's Move up and Move down buttons set it for you." state={state} initial={initial} />
        <StatusField state={state} initial={initial} />
      </Section>
      <SeoSection state={state} initial={initial} kind="category" />
      <Actions cancelHref="/admin/categories/" editing={editing} noun="category" />
    </form>
  );
}

export function MoveCategoryButtons({ id, name, first, last }: { id: string; name: string; first: boolean; last: boolean }) {
  const [state, run] = useActionState(moveCategoryAction, IDLE);
  const btn = "inline-flex size-11 items-center justify-center rounded-control border border-border bg-white text-heading hover:bg-bg-alt disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <form action={run} className="flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <button type="submit" name="direction" value="up" className={btn} disabled={first} aria-label={`Move ${name} up`}>
        <ArrowUp aria-hidden="true" className="size-4" />
      </button>
      <button type="submit" name="direction" value="down" className={btn} disabled={last} aria-label={`Move ${name} down`}>
        <ArrowDown aria-hidden="true" className="size-4" />
      </button>
      <span role="status" className="sr-only">
        {state.status !== "idle" ? state.message : ""}
      </span>
    </form>
  );
}

/* --------------------------------- offers --------------------------------- */

export type OfferFormOptions = { stores: Option[]; occasions: Option[]; audiences: Option[]; categories?: Option[]; labels?: Option[] };

const OFFER_TYPE_OPTIONS: Option[] = [
  { value: "percent", label: "Percent off" },
  { value: "fixed", label: "Amount off" },
  { value: "free_shipping", label: "Free shipping" },
  { value: "bogo", label: "Buy one, get one" },
  { value: "free_gift", label: "Free gift" },
  { value: "starting_price", label: "Starting price" },
  { value: "sale", label: "Sale" },
  { value: "other", label: "Other" },
];
const TRI = (yes: string, no: string): Option[] => [
  { value: "unknown", label: "Not known" },
  { value: yes === "storewide" ? "storewide" : "allowed", label: yes === "storewide" ? "Storewide" : "Allowed" },
  { value: no === "specific" ? "specific" : "not_allowed", label: no === "specific" ? "Specific products" : "Not allowed" },
];

function Schedule({ state, initial }: { state: FormState; initial: Values }) {
  return (
    <>
      <Text name="starts_at" type="datetime-local" label="Starts (Eastern time)" hint="Leave empty to start when published." state={state} initial={initial} />
      <Text name="expires_at" type="datetime-local" label="Expires (Eastern time)" hint="As stated by the merchant. Never guess a date." state={state} initial={initial} />
    </>
  );
}

function Placement({ state, initial, options }: { state: FormState; initial: Values; options: OfferFormOptions }) {
  return (
    <Section title="Holiday and special discount pages" description="Only when the merchant ties the offer to the occasion or limits it to the group. Never inferred.">
      <CheckboxGroup name="occasions" legend="Occasions" options={options.occasions} state={state} initial={initial} columns={3} />
      <CheckboxGroup name="audiences" legend="Only for" options={options.audiences} state={state} initial={initial} />
    </Section>
  );
}

export function CouponForm({ initial, options, verification }: { initial: Values; options: OfferFormOptions; verification?: ReactNode }) {
  const { state, run, formRef, messageRef } = useEditor(saveCouponAction);
  const editing = Boolean(initial.id);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="coupon-form">
      <FormMessage state={state} messageRef={messageRef} />
      <Hidden initial={initial} />
      <Section title="Offer">
        <SelectField name="store_slug" label="Store" options={options.stores} placeholder="Choose a store…" required state={state} initial={initial} />
        <Text name="title" label="Title" required maxLength={100} hint='Short and factual, e.g. "20% off sitewide". Up to 100 characters.' state={state} initial={initial} />
        <SelectField name="offer_type" label="Offer type" options={OFFER_TYPE_OPTIONS} placeholder="Choose…" required state={state} initial={initial} />
        <Text name="code" label="Coupon code" hint="Empty for an offer without a code. A live coupon with the same code at this store is refused." maxLength={64} spellCheck={false} autoCapitalize="characters" state={state} initial={initial} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Text name="discount_percent" label="Percent off" inputMode="decimal" hint="For Percent off only, e.g. 20." state={state} initial={initial} />
          <Text name="discount_amount" label="Amount off ($)" inputMode="decimal" hint="For Amount off only, e.g. 15.50." state={state} initial={initial} />
        </div>
        <Text name="min_spend" label="Minimum order ($)" inputMode="decimal" state={state} initial={initial} />
        <Text name="destination_url" type="url" inputMode="url" label="Offer page" hint="https only. Empty uses the store's website." spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        <Schedule state={state} initial={initial} />
        <StatusField state={state} initial={initial} />
        {verification}
      </Section>
      <Section title="Terms">
        <Text name="description" label="Description" multiline rows={3} maxLength={2000} state={state} initial={initial} />
        <Text name="restrictions" label="Restrictions" multiline rows={3} maxLength={2000} hint="Exclusions and limits, as the merchant states them." state={state} initial={initial} />
        <Text name="eligibility" label="Eligibility" maxLength={1000} hint="e.g. New customers only." state={state} initial={initial} />
        <Text name="products" label="Products" multiline rows={2} maxLength={1000} state={state} initial={initial} />
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField name="applies_to" label="Applies to" options={TRI("storewide", "specific")} state={state} initial={initial} />
          <SelectField name="stacking" label="Combines with other offers" options={TRI("allowed", "not_allowed")} state={state} initial={initial} />
        </div>
      </Section>
      <Section title="Labels">
        <Toggle name="featured" label="Featured" hint="Preferred for Today's best coupons." state={state} initial={initial} />
        <Toggle name="staff_pick" label="Staff pick" hint="Shows a Staff pick badge. Staff only." state={state} initial={initial} />
      </Section>
      <Placement state={state} initial={initial} options={options} />
      <Actions cancelHref="/admin/coupons/" editing={editing} noun="coupon" />
    </form>
  );
}

export function DealForm({ initial, options, imagePreview, images }: { initial: Values; options: OfferFormOptions; imagePreview?: ReactNode; images?: MediaOption[] }) {
  const { state, run, formRef, messageRef } = useEditor(saveDealAction);
  const editing = Boolean(initial.id);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="deal-form">
      <FormMessage state={state} messageRef={messageRef} />
      <Hidden initial={initial} />
      <Section title="Deal">
        <SelectField name="store_slug" label="Store" options={options.stores} placeholder="Choose a store…" required state={state} initial={initial} />
        <Text name="title" label="Title" required maxLength={150} state={state} initial={initial} />
        <Text name="product_name" label="Product name" required maxLength={200} state={state} initial={initial} />
        <Text name="slug" label="Slug" hint="The address: /deal/slug/. Leave empty to generate it. Changing it on a published deal redirects the old address." maxLength={100} spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        <Text name="destination_url" type="url" inputMode="url" label="Product page" required hint="https only." spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Text name="price_original" label="Original price ($)" inputMode="decimal" hint="Only if the merchant shows it." state={state} initial={initial} />
          <Text name="price_sale" label="Sale price ($)" inputMode="decimal" state={state} initial={initial} />
        </div>
        <p className="text-sm text-muted-strong">The percentage off is calculated from the two prices and never entered.</p>
        <Schedule state={state} initial={initial} />
        <StatusField state={state} initial={initial} />
      </Section>
      <Section title="Details">
        <Text name="description" label="Description" multiline rows={4} maxLength={5000} state={state} initial={initial} />
        <Text name="reasons" label="Why it is a good deal" multiline rows={3} maxLength={2000} state={state} initial={initial} />
        <CheckboxGroup name="category_slugs" legend="Categories" options={options.categories ?? []} state={state} initial={initial} hint="Up to 10." columns={3} />
      </Section>
      <Section title="Image" description="Product photos only with permission. Choose one from the media library, or an image URL on an approved host (none is approved yet). Without a published image the deal shows its generated placeholder.">
        {imagePreview}
        {images ? <MediaPicker name="image_media" legend="Image from the media library" options={images} state={state} initial={initial} emptyHref="/admin/media/new/?kind=deal_image" /> : null}
        <Text name="image_url" type="url" inputMode="url" label="Image URL" hint="Only on an approved image host. No host is approved yet." spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        <Text name="image_alt" label="Image description" maxLength={200} hint="Describes the product, for screen readers. For a library image, leave it empty to use the image's own alt text." state={state} initial={initial} />
        {editing ? <Toggle name="remove_image" label="Remove the current image" state={state} initial={{}} /> : null}
      </Section>
      <Section title="Labels">
        <Toggle name="featured" label="Featured" hint="Can appear in Today's hottest picks (needs an image)." state={state} initial={initial} />
        <CheckboxGroup name="labels" legend="Labels" options={options.labels ?? []} state={state} initial={initial} hint="Staff labels shown on the deal." />
      </Section>
      <Placement state={state} initial={initial} options={options} />
      <Actions cancelHref="/admin/deals/" editing={editing} noun="deal" />
    </form>
  );
}
