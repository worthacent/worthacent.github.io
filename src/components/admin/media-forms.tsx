"use client";

import { useEffect, useId, useState } from "react";
import { deleteMediaAction, saveMediaAction, setMediaStatusAction, uploadMediaAction } from "@/features/admin/media/actions";
import {
  MEDIA_ACCEPT,
  MEDIA_ALT_MAX,
  MEDIA_ATTRIBUTION_MAX,
  MEDIA_KINDS,
  MEDIA_KIND_SPECS,
  MEDIA_MAX_UPLOAD_BYTES,
  MEDIA_RIGHTS_BASES,
  MEDIA_RIGHTS_LABELS,
  MEDIA_RIGHTS_NOTE_MAX,
  MEDIA_TITLE_MAX,
  formatBytes,
  type MediaKind,
} from "@/features/media/limits";
import type { FormState } from "@/features/accounts/form-state";
import { FormMessage, PasswordField, SubmitButton } from "@/components/account/form-kit";
import { ButtonLink } from "@/components/ui/button";
import { Checkbox, FormField, Input, Radio } from "@/components/ui/form";
import { Hidden, Section, SelectField, Text, pick, useEditor, type Values } from "./catalog-forms";

/**
 * Media library forms (Phase 8D, D-080). Rights are confirmed at upload and
 * again whenever the rights details change. Radios are uncontrolled and keyed
 * on the value the server echoes back (React resets a form after its action;
 * see DecisionChoice in moderation-forms.tsx).
 */

const KIND_OPTIONS = MEDIA_KINDS.map((k) => ({ value: k, label: MEDIA_KIND_SPECS[k].label }));

function RightsFields({ state, initial, confirmRequired }: { state: FormState; initial: Values; confirmRequired: boolean }) {
  const echoed = pick(state, initial, "rights_basis");
  const confirmError = state.fieldErrors?.rights_confirm;
  return (
    <Section
      title="Usage rights"
      description="Upload only images WorthACent may use: its own work, or an image with written permission, a licence or a public-domain source. Never copy images from other websites."
    >
      <fieldset aria-describedby={state.fieldErrors?.rights_basis ? "rights-basis-error" : undefined}>
        <legend className="text-sm font-medium text-heading">
          Why WorthACent may use it<span className="text-danger" aria-hidden="true"> *</span>
          <span className="sr-only"> (required)</span>
        </legend>
        <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
          {MEDIA_RIGHTS_BASES.map((b) => (
            <Radio key={`${b}-${echoed}`} name="rights_basis" value={b} defaultChecked={echoed === b} label={MEDIA_RIGHTS_LABELS[b]} />
          ))}
        </div>
        {state.fieldErrors?.rights_basis ? (
          <p id="rights-basis-error" className="text-sm font-medium text-danger-fg">
            {state.fieldErrors.rights_basis}
          </p>
        ) : null}
      </fieldset>
      <Text
        name="rights_note"
        label="Permission, licence or source"
        multiline
        rows={3}
        maxLength={MEDIA_RIGHTS_NOTE_MAX}
        hint="Required unless WorthACent created it: who gave permission and when, or the licence or source, and where the proof is kept. Staff only."
        state={state}
        initial={initial}
      />
      <Text name="attribution" label="Credit line" maxLength={MEDIA_ATTRIBUTION_MAX} hint="Optional. Shown with the image where a licence requires credit." state={state} initial={initial} />
      <div>
        <Checkbox
          key={`confirm-${state.status}`}
          name="rights_confirm"
          value="yes"
          label="I confirm WorthACent has the right to use this image as described"
          hint={confirmRequired ? undefined : "Needed only when you change the rights details."}
          aria-invalid={confirmError ? true : undefined}
          aria-describedby={confirmError ? "rights-confirm-error" : undefined}
        />
        {confirmError ? (
          <p id="rights-confirm-error" className="text-sm font-medium text-danger-fg">
            {confirmError}
          </p>
        ) : null}
      </div>
    </Section>
  );
}

function DescriptionFields({ state, initial }: { state: FormState; initial: Values }) {
  return (
    <>
      <Text name="title" label="Name" required maxLength={MEDIA_TITLE_MAX} hint="For staff, to find it in the library." state={state} initial={initial} />
      <Text name="alt" label="Alt text" required maxLength={MEDIA_ALT_MAX} hint="Describes the image for people who cannot see it, e.g. “Blue running shoe, side view”." state={state} initial={initial} />
    </>
  );
}

/** Upload: the file is checked and re-encoded on the server; the preview here is only a convenience. */
export function MediaUploadForm({ initial }: { initial: Values }) {
  const { state, run, formRef, messageRef } = useEditor(uploadMediaAction);
  // The preview belongs to the form state it was chosen in: React clears the
  // file input when the action returns, so a new state hides the old preview.
  const [chosen, setChosen] = useState<{ url: string; name: string; bytes: number; width?: number; height?: number; state: FormState } | null>(null);
  const preview = chosen && chosen.state === state ? chosen : null;
  const [kind, setKind] = useState<MediaKind>(() => (pick(state, initial, "kind") as MediaKind) || "logo");
  const fileId = `f-file-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const spec = MEDIA_KIND_SPECS[kind] ?? MEDIA_KIND_SPECS.logo;

  useEffect(() => () => (chosen ? URL.revokeObjectURL(chosen.url) : undefined), [chosen]);

  const tooBig = preview ? preview.bytes > MEDIA_MAX_UPLOAD_BYTES : false;
  const tooSmall = preview?.width && preview.height ? preview.width < spec.minWidth || preview.height < spec.minHeight : false;
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="media-upload-form">
      <FormMessage state={state} messageRef={messageRef} />
      <Section title="Image" description={`JPEG, PNG or WebP, up to ${formatBytes(MEDIA_MAX_UPLOAD_BYTES)}. It is re-encoded as WebP and its metadata (camera, location) is removed.`}>
        <div
          onChange={(e) => {
            if (e.target instanceof HTMLSelectElement) setKind((e.target.value as MediaKind) || "logo");
          }}
        >
          <SelectField name="kind" label="What it is for" required options={KIND_OPTIONS} state={state} initial={initial} hint={`${spec.use}. At least ${spec.minWidth} × ${spec.minHeight} pixels; stored at up to ${spec.maxWidth} × ${spec.maxHeight} and ${formatBytes(spec.maxOutputBytes)}.`} />
        </div>
        <FormField id={fileId} label="File" required error={state.fieldErrors?.file} hint={state.status === "error" ? "Choose the file again." : undefined}>
          {(a11y) => (
            <Input
              {...a11y}
              type="file"
              name="file"
              accept={MEDIA_ACCEPT}
              className="h-auto py-2"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                if (!f) return setChosen(null);
                const url = URL.createObjectURL(f);
                setChosen({ url, name: f.name, bytes: f.size, state });
                const img = new Image();
                img.onload = () => setChosen((p) => (p && p.url === url ? { ...p, width: img.naturalWidth, height: img.naturalHeight } : p));
                img.src = url;
              }}
            />
          )}
        </FormField>
        {preview ? (
          <div className="flex flex-col gap-3 rounded-control border border-border bg-bg-alt p-3 sm:flex-row sm:items-center" data-testid="media-preview">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of a file that is not uploaded yet */}
            <img src={preview.url} alt="Preview of the chosen file" className="max-h-40 w-auto max-w-full self-start rounded-control border border-border bg-white object-contain" />
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted-strong">File</dt>
              <dd className="break-all">{preview.name}</dd>
              <dt className="text-muted-strong">Size</dt>
              <dd className={tooBig ? "font-medium text-danger-fg" : undefined}>{formatBytes(preview.bytes)}</dd>
              <dt className="text-muted-strong">Pixels</dt>
              <dd className={tooSmall ? "font-medium text-danger-fg" : undefined}>{preview.width ? `${preview.width} × ${preview.height}` : "…"}</dd>
            </dl>
          </div>
        ) : null}
      </Section>
      <Section title="Description">
        <DescriptionFields state={state} initial={initial} />
      </Section>
      <RightsFields state={state} initial={initial} confirmRequired />
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Uploading…">Upload</SubmitButton>
        <ButtonLink href="/admin/media/" variant="outline" size="lg">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}

export function MediaDetailsForm({ initial }: { initial: Values }) {
  const { state, run, formRef, messageRef } = useEditor(saveMediaAction);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="media-details-form">
      <FormMessage state={state} messageRef={messageRef} />
      <Hidden initial={initial} />
      <Section title="Description">
        <DescriptionFields state={state} initial={initial} />
      </Section>
      <RightsFields state={state} initial={initial} confirmRequired={false} />
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Saving…">Save changes</SubmitButton>
        <ButtonLink href="/admin/media/" variant="outline" size="lg">
          Back to the library
        </ButtonLink>
      </div>
    </form>
  );
}

const STATUS_BUTTONS: Record<string, { decision: string; label: string; primary?: boolean }[]> = {
  draft: [
    { decision: "publish", label: "Publish", primary: true },
    { decision: "archive", label: "Archive" },
  ],
  published: [
    { decision: "unpublish", label: "Back to draft" },
    { decision: "archive", label: "Archive" },
  ],
  archived: [{ decision: "restore", label: "Restore as draft", primary: true }],
};

export function MediaStatusForm({ id, updatedAt, status }: { id: string; updatedAt: string; status: string }) {
  const { state, run, formRef, messageRef } = useEditor(setMediaStatusAction);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-3" data-testid="media-status-form">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="updated_at" value={updatedAt} />
      <div className="flex flex-wrap gap-2">
        {(STATUS_BUTTONS[status] ?? []).map((b) => (
          <SubmitButton key={b.decision} name="decision" value={b.decision} variant={b.primary ? "primary" : "outline"} pendingLabel="Saving…">
            {b.label}
          </SubmitButton>
        ))}
      </div>
    </form>
  );
}

export function MediaDeleteForm({ id, updatedAt }: { id: string; updatedAt: string }) {
  const { state, run, formRef, messageRef } = useEditor(deleteMediaAction);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-3" data-testid="media-delete-form">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="updated_at" value={updatedAt} />
      <PasswordField name="password" label="Your password" autoComplete="current-password" state={state} />
      <div>
        <SubmitButton variant="danger" pendingLabel="Deleting…">
          Delete image
        </SubmitButton>
      </div>
    </form>
  );
}
