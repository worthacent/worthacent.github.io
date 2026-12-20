"use client";

import { useId } from "react";
import type { FormState } from "@/features/accounts/form-state";
import { deleteArticleAction, deleteAuthorAction, saveArticleAction, saveAuthorAction } from "@/features/admin/content/actions";
import {
  ARTICLE_EXCERPT_MAX,
  ARTICLE_KIND_HINTS,
  ARTICLE_KIND_LABELS,
  ARTICLE_KINDS,
  ARTICLE_MAX_AUTHORS,
  ARTICLE_MAX_SOURCES,
  ARTICLE_TITLE_MAX,
  AUTHOR_BIO_MAX,
  AUTHOR_MAX_LINKS,
  AUTHOR_NAME_MAX,
  AUTHOR_TITLE_MAX,
  CONSENT_NOTE_MAX,
  SEO_DESCRIPTION_MAX,
  SEO_TITLE_MAX,
} from "@/features/content/limits";
import { FormMessage, PasswordField, SubmitButton } from "@/components/account/form-kit";
import { ButtonLink } from "@/components/ui/button";
import { Checkbox, Radio } from "@/components/ui/form";
import { CheckboxGroup, Hidden, pick, Section, Text, Toggle, useEditor, type Option, type Values } from "./catalog-forms";
import { MediaPicker, type MediaOption } from "./media-picker";

/**
 * Article and author editors (Phase 8E, D-081). Bodies are Markdown without
 * raw HTML. Authors must be real people who agreed to a public profile
 * (D-047): consent is recorded once, with who recorded it and when.
 */

const CONTENT_STATUS_OPTIONS: Option[] = [
  { value: "draft", label: "Draft", hint: "Only staff can see it." },
  { value: "published", label: "Published", hint: "Shown on the site." },
  { value: "archived", label: "Archived", hint: "Hidden; kept for history." },
];

function RadioGroup({ name, legend, options, state, initial, fallback, columns = 3 }: { name: string; legend: string; options: Option[]; state: FormState; initial: Values; fallback: string; columns?: 2 | 3 }) {
  const value = pick(state, initial, name) || fallback;
  const error = state.fieldErrors?.[name];
  const errorId = useId();
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="text-sm font-medium text-heading">
        {legend}
        <span className="text-danger" aria-hidden="true"> *</span>
        <span className="sr-only"> (required)</span>
      </legend>
      <div className={`mt-1 grid gap-x-4 ${columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {options.map((o) => (
          <Radio key={`${o.value}-${state.status}-${value}`} name={name} value={o.value} defaultChecked={value === o.value} label={o.label} hint={o.hint} />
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

function SeoFields({ state, initial }: { state: FormState; initial: Values }) {
  return (
    <Section title="Search engines" description="Optional. Empty fields use the article's title and summary.">
      <Text name="seo_title" label="SEO title" hint={`Up to ${SEO_TITLE_MAX} characters.`} maxLength={SEO_TITLE_MAX} state={state} initial={initial} />
      <Text name="seo_description" label="SEO description" hint={`Up to ${SEO_DESCRIPTION_MAX} characters.`} multiline rows={2} maxLength={SEO_DESCRIPTION_MAX} state={state} initial={initial} />
      <Toggle name="seo_noindex" label="Ask search engines not to index this article" state={state} initial={initial} />
    </Section>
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

const KIND_OPTIONS: Option[] = ARTICLE_KINDS.map((k) => ({ value: k, label: ARTICLE_KIND_LABELS[k], hint: ARTICLE_KIND_HINTS[k] }));

export function ArticleForm({ initial, authors, images }: { initial: Values; authors: Option[]; images?: MediaOption[] }) {
  const { state, run, formRef, messageRef } = useEditor(saveArticleAction);
  const editing = Boolean(initial.id);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="article-form">
      <FormMessage state={state} messageRef={messageRef} />
      <Hidden initial={initial} />
      <Section title="Article">
        <RadioGroup name="kind" legend="Type" options={KIND_OPTIONS} state={state} initial={initial} fallback="guide" columns={2} />
        <Text name="title" label="Title" required maxLength={ARTICLE_TITLE_MAX} state={state} initial={initial} />
        <Text name="slug" label="Slug" hint="The address: /blog/slug/. Leave empty to generate it from the title. Changing it on a published article redirects the old address." maxLength={100} spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        <Text name="excerpt" label="Summary" hint={`One or two sentences for lists and search results. Required to publish. Up to ${ARTICLE_EXCERPT_MAX} characters.`} multiline rows={2} maxLength={ARTICLE_EXCERPT_MAX} state={state} initial={initial} />
        <Text
          name="body"
          label="Article text"
          multiline
          rows={18}
          hint={
            <>
              Markdown: <code>## Heading</code>, <code>### Subheading</code>, <code>**bold**</code>, <code>*italic*</code>, <code>- list item</code>, <code>1. numbered</code>, <code>&gt; quote</code>, <code>[link text](https://…)</code>. HTML is shown as text, not run. State only facts you can check, and cite them under Sources.
            </>
          }
          state={state}
          initial={initial}
        />
        <RadioGroup name="status" legend="Status" options={CONTENT_STATUS_OPTIONS} state={state} initial={initial} fallback="draft" />
      </Section>
      <Section title="Authors" description="Only people with a profile appear here. An article is published only when every author's profile is published.">
        <CheckboxGroup name="author_ids" legend="Written by" options={authors} state={state} initial={initial} hint={`Up to ${ARTICLE_MAX_AUTHORS}. No profile yet? Add one under Authors first.`} />
      </Section>
      <Section title="Sources" description="Where the facts and figures come from. Shown at the end of the article.">
        <Text name="sources" label="Source links" multiline rows={4} hint={`One per line: label | https://address. Up to ${ARTICLE_MAX_SOURCES}.`} spellCheck={false} state={state} initial={initial} />
      </Section>
      <Section title="Display">
        <Toggle name="featured" label="Feature this article" hint="Featured articles lead the homepage's guides band." state={state} initial={initial} />
        {images ? <MediaPicker name="featured_media" legend="Featured image" hint="Shown at the top of the article and on its card. Without one, the article shows no image." options={images} state={state} initial={initial} emptyHref="/admin/media/new/?kind=article_image" noneHint="No image." /> : null}
      </Section>
      <SeoFields state={state} initial={initial} />
      <Actions cancelHref="/admin/articles/" editing={editing} noun="article" />
    </form>
  );
}

export function AuthorForm({ initial, photos, consent }: { initial: Values; photos?: MediaOption[]; consent?: { by: string; at: string; note: string } }) {
  const { state, run, formRef, messageRef } = useEditor(saveAuthorAction);
  const editing = Boolean(initial.id);
  const confirmed = pick(state, initial, "consent_confirm") === "yes";
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="author-form">
      <FormMessage state={state} messageRef={messageRef} />
      <Hidden initial={initial} />
      <Section title="Profile" description="A real person who writes or reviews WorthACent articles. Never invent an author or use a name without permission.">
        <Text name="name" label="Name" required maxLength={AUTHOR_NAME_MAX} state={state} initial={initial} />
        <Text name="slug" label="Slug" hint="The address: /author/slug/. Leave empty to generate it from the name." maxLength={100} spellCheck={false} autoCapitalize="none" state={state} initial={initial} />
        <Text name="job_title" label="Job title" hint="Optional, e.g. Deals editor." maxLength={AUTHOR_TITLE_MAX} state={state} initial={initial} />
        <Text name="bio" label="Biography" multiline rows={5} maxLength={AUTHOR_BIO_MAX} hint="Factual: experience and what they cover. Plain text." state={state} initial={initial} />
        <Text name="links" label="Links" multiline rows={3} hint={`Optional, one per line: label | https://address. Up to ${AUTHOR_MAX_LINKS}.`} spellCheck={false} state={state} initial={initial} />
        <RadioGroup name="status" legend="Status" options={CONTENT_STATUS_OPTIONS} state={state} initial={initial} fallback="draft" />
      </Section>
      <Section title="Consent" description="Required before the profile can be published.">
        {consent ? (
          <p className="text-sm" data-testid="consent-recorded">
            Consent recorded by {consent.by} on {consent.at}: “{consent.note}”
          </p>
        ) : (
          <>
            <Checkbox
              key={`consent-${state.status}-${confirmed}`}
              name="consent_confirm"
              value="yes"
              defaultChecked={confirmed}
              label="This person agreed to a public author profile with this name, text and photo"
              aria-invalid={state.fieldErrors?.consent_confirm ? true : undefined}
              aria-describedby={state.fieldErrors?.consent_confirm ? "consent-confirm-error" : undefined}
            />
            {state.fieldErrors?.consent_confirm ? (
              <p id="consent-confirm-error" className="text-sm font-medium text-danger-fg">
                {state.fieldErrors.consent_confirm}
              </p>
            ) : null}
            <Text name="consent_note" label="How consent was given" multiline rows={2} maxLength={CONSENT_NOTE_MAX} hint="For example: written agreement by email on a date, kept in the editorial records. Do not paste personal contact details." state={state} initial={initial} />
          </>
        )}
      </Section>
      {photos ? (
        <Section title="Photo" description="Optional. Use only a photo the person supplied or approved.">
          <MediaPicker name="photo_media" legend="Author photo" options={photos} state={state} initial={initial} emptyHref="/admin/media/new/?kind=author_image" noneHint="No photo." />
        </Section>
      ) : null}
      <Actions cancelHref="/admin/authors/" editing={editing} noun="author" />
    </form>
  );
}

export function DeleteDraftForm({ kind, id, updatedAt }: { kind: "article" | "author"; id: string; updatedAt: string }) {
  const { state, run, formRef, messageRef } = useEditor(kind === "article" ? deleteArticleAction : deleteAuthorAction);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-3" data-testid={`${kind}-delete-form`}>
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="updated_at" value={updatedAt} />
      <PasswordField name="password" label="Your password" autoComplete="current-password" state={state} />
      <div>
        <SubmitButton variant="danger" pendingLabel="Deleting…">
          Delete draft
        </SubmitButton>
      </div>
    </form>
  );
}
