"use client";

import { useState } from "react";
import { saveSeoAction } from "@/features/admin/seo/actions";
import { saveRedirectAction } from "@/features/admin/redirects/actions";
import { SEO_DESCRIPTION_MAX, SEO_TITLE_MAX } from "@/features/content/limits";
import { FormMessage, PasswordField, SubmitButton } from "@/components/account/form-kit";
import { ButtonLink } from "@/components/ui/button";
import { pick, Section, SelectField, Text, Toggle, useEditor, type Values } from "./catalog-forms";
import { MediaPicker, type MediaOption } from "./media-picker";

/** SEO settings and redirect editors (Phase 8E, D-081). */

/** A plain search-result preview. Search engines choose their own display; this is only a guide. */
function SnippetPreview({ title, description, path, fallbackTitle, fallbackDescription }: { title: string; description: string; path: string; fallbackTitle: string; fallbackDescription: string }) {
  const t = title.trim() || fallbackTitle;
  const d = description.trim() || fallbackDescription;
  return (
    <div className="rounded-card border border-border bg-white p-4" data-testid="seo-snippet">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-strong">Search result preview (a guide only)</p>
      <p className="mt-2 text-xs text-muted-strong">worthacent.com{path}</p>
      <p className="mt-0.5 text-lg leading-snug text-brand-700">{t.length > 60 ? `${t.slice(0, 59)}…` : t}</p>
      <p className="mt-0.5 text-sm text-body">{d.length > 160 ? `${d.slice(0, 159)}…` : d}</p>
      <p className="mt-2 text-xs text-muted-strong">
        Title {t.length}/{SEO_TITLE_MAX} · Description {d.length}/{SEO_DESCRIPTION_MAX}
      </p>
    </div>
  );
}

export function SeoForm({ initial, path, generated, images }: { initial: Values; path: string; generated: { title: string; description: string }; images?: MediaOption[] }) {
  const { state, run, formRef, messageRef } = useEditor(saveSeoAction);
  const [live, setLive] = useState(() => ({ title: pick(state, initial, "title"), description: pick(state, initial, "description") }));
  return (
    <form
      ref={formRef}
      action={run}
      noValidate
      className="flex flex-col gap-5"
      data-testid="seo-form"
      onInput={(e) => {
        const t = e.target as HTMLInputElement;
        if (t.name === "title" || t.name === "description") setLive((s) => ({ ...s, [t.name]: t.value }));
      }}
    >
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="key" value={String(initial.key)} />
      {typeof initial.updated_at === "string" && initial.updated_at ? <input type="hidden" name="updated_at" value={initial.updated_at} /> : null}
      <Section title="Search result" description="Empty fields keep the page's generated title and description.">
        <Text name="title" label="Title" hint={`Up to ${SEO_TITLE_MAX} characters. Generated: “${generated.title}”`} maxLength={SEO_TITLE_MAX} state={state} initial={initial} />
        <Text name="description" label="Description" hint={`Up to ${SEO_DESCRIPTION_MAX} characters.`} multiline rows={3} maxLength={SEO_DESCRIPTION_MAX} state={state} initial={initial} />
        <SnippetPreview title={live.title} description={live.description} path={path} fallbackTitle={generated.title} fallbackDescription={generated.description} />
      </Section>
      <Section title="Indexing" description="Before launch the whole site asks search engines not to index it, whatever is set here. These settings take effect at launch.">
        <Text name="canonical_path" label="Canonical path" hint={`Optional. A path on this site, e.g. ${path}. Empty uses the page's own address.`} spellCheck={false} autoCapitalize="none" maxLength={300} state={state} initial={initial} />
        <Toggle name="noindex" label="Ask search engines not to index this page" state={state} initial={initial} />
        <Toggle name="sitemap" label="Include in the sitemap" hint="Read by the sitemaps when they are built at launch." state={state} initial={initial} />
      </Section>
      {images ? (
        <Section title="Sharing image" description="Shown when the page is shared on social networks. Without one, the site's default image is used.">
          <MediaPicker name="social_media" legend="Image from the media library" options={images} state={state} initial={initial} emptyHref="/admin/media/new/?kind=social" noneHint="Use the site's default sharing image." />
        </Section>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Saving…">Save settings</SubmitButton>
        <ButtonLink href="/admin/seo/" variant="outline" size="lg">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}

const CODES = [
  { value: "301", label: "301 Moved permanently (usual)" },
  { value: "308", label: "308 Permanent redirect (keeps the request method)" },
];

export function RedirectForm({ initial }: { initial: Values }) {
  const { state, run, formRef, messageRef } = useEditor(saveRedirectAction);
  const editing = Boolean(initial.id);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="redirect-form">
      <FormMessage state={state} messageRef={messageRef} />
      {editing ? (
        <>
          <input type="hidden" name="id" value={String(initial.id)} />
          <input type="hidden" name="updated_at" value={String(initial.updated_at)} />
        </>
      ) : null}
      <Section title="Redirect" description="Sends visitors and search engines from an old address to a new one on this site.">
        {editing ? (
          <p className="text-sm">
            From <code className="font-medium">{String(initial.from_path)}</code> (the old address cannot be changed; create another redirect instead)
          </p>
        ) : (
          <Text name="from_path" label="Old address" required hint="A store, category, deal, article or author path, e.g. /store/old-name/." spellCheck={false} autoCapitalize="none" maxLength={300} state={state} initial={initial} />
        )}
        <Text name="to_path" label="New address" required hint="A path on this site, e.g. /store/new-name/." spellCheck={false} autoCapitalize="none" maxLength={300} state={state} initial={initial} />
        <SelectField name="status_code" label="Type" options={CODES} state={state} initial={initial} />
        <Toggle name="active" label="Active" hint="Inactive redirects are kept for history and do nothing." state={state} initial={initial} />
      </Section>
      <PasswordField name="password" label="Your password" autoComplete="current-password" state={state} hint="A wrong redirect can hide a page, so confirm it is you." />
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Saving…">{editing ? "Save changes" : "Create redirect"}</SubmitButton>
        <ButtonLink href="/admin/redirects/" variant="outline" size="lg">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
