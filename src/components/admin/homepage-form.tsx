"use client";

import { saveHomepageAction } from "@/features/admin/homepage/actions";
import { FormMessage, SubmitButton } from "@/components/account/form-kit";
import { CheckboxGroup, Section, SelectField, Text, Toggle, useEditor, type Option, type Values } from "./catalog-forms";
import { MediaPicker, type MediaOption } from "./media-picker";

/**
 * Homepage settings editor (Phase 8D, D-080). Field names, labels and limits
 * come from the server (features/admin/homepage/form.ts), so the form and the
 * validation cannot disagree.
 */

export type NumberField = { name: string; label: string; max: number };
export type HomepageFormConfig = {
  thresholds: NumberField[];
  limits: NumberField[];
  weights: { name: string; label: string }[];
  groupFields: string[];
  groups: Option[];
  sections: Option[];
  maxPinned: number;
};

export function HomepageSettingsForm({ initial, config, banners }: { initial: Values; config: HomepageFormConfig; banners: MediaOption[] | null }) {
  const { state, run, formRef, messageRef } = useEditor(saveHomepageAction);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="homepage-form">
      <FormMessage state={state} messageRef={messageRef} />
      {typeof initial.updated_at === "string" && initial.updated_at ? <input type="hidden" name="updated_at" value={initial.updated_at} /> : null}

      <Section
        title="Promotional banner"
        description="Optional. Shown below the statistics only while it is switched on, within its dates, and its image is published in the media library. Without it the homepage is unchanged."
      >
        {banners ? (
          <MediaPicker
            name="banner_media"
            legend="Banner image"
            hint="Images uploaded as “Banner”. A draft image can be chosen now; it appears once it is published."
            options={banners}
            state={state}
            initial={initial}
            emptyHref="/admin/media/new/?kind=banner"
          />
        ) : (
          <p className="text-sm text-muted-strong">The media library is not available yet, so a banner cannot be chosen.</p>
        )}
        <Text name="banner_alt" label="Banner text for screen readers" hint="What the banner says or shows. Required with an image." maxLength={200} state={state} initial={initial} />
        <Text name="banner_href" label="Links to" hint="Optional. A page of this site, such as /deals/. Links to other sites are not allowed." spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Text name="banner_starts_at" type="datetime-local" label="Show from" hint="Optional. Eastern Time." state={state} initial={initial} />
          <Text name="banner_ends_at" type="datetime-local" label="Show until" hint="Optional. Eastern Time." state={state} initial={initial} />
        </div>
        <Toggle name="banner_active" label="Show the banner" state={state} initial={initial} />
      </Section>

      <Section title="Sections" description="Hide a section the homepage would otherwise show. Hiding never makes an empty section appear.">
        <CheckboxGroup name="hidden_sections" legend="Hidden sections" options={config.sections} state={state} initial={initial} columns={2} />
      </Section>

      <Section
        title="Today's best coupons"
        description={`Pinned coupons are shown first, in this order. Up to ${config.maxPinned}; each must be published and not expired. Other coupons are ranked by the rules below.`}
      >
        <Text name="pinned_offers" label="Pinned coupon IDs" hint="One ID per line, as shown in the coupon list." multiline rows={3} spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        <fieldset>
          <legend className="text-sm font-medium text-heading">Offer group order</legend>
          <p className="mt-1 text-sm text-muted">Coupons are taken from the groups in turn. Values are compared only within a group.</p>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            {config.groupFields.map((name, i) => (
              <SelectField key={name} name={name} label={`Position ${i + 1}`} options={config.groups} state={state} initial={initial} />
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-medium text-heading">Ranking weights</legend>
          <p className="mt-1 text-sm text-muted">From 0 to 1. A higher weight counts for more within a group.</p>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            {config.weights.map((w) => (
              <Text key={w.name} name={w.name} label={w.label} inputMode="decimal" state={state} initial={initial} />
            ))}
          </div>
        </fieldset>
      </Section>

      <Section title="When sections appear" description="A section appears only when it has at least this many real records. No empty sections are ever shown.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {config.thresholds.map((f) => (
            <Text key={f.name} name={f.name} label={f.label} hint={`1 to ${f.max}.`} inputMode="numeric" state={state} initial={initial} />
          ))}
        </div>
        <Text name="activity_window_days" label="Recent activity window (days)" hint="1 to 90." inputMode="numeric" state={state} initial={initial} />
      </Section>

      <Section title="How many items each section shows">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {config.limits.map((f) => (
            <Text key={f.name} name={f.name} label={f.label} hint={`1 to ${f.max}.`} inputMode="numeric" state={state} initial={initial} />
          ))}
        </div>
      </Section>

      <div>
        <SubmitButton pendingLabel="Saving…">Save homepage settings</SubmitButton>
      </div>
    </form>
  );
}
