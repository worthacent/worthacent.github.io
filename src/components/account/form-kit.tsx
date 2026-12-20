"use client";

import { Eye, EyeOff } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/features/accounts/form-state";
import { Alert } from "@/components/ui/alert";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { FormField, Input, Textarea } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";

/**
 * Shared pieces for account and community forms (WCAG 3.3.1–3.3.3, 4.1.3):
 * - errors are tied to fields with aria-describedby / aria-invalid (FormField)
 * - after a failed submit, focus moves to the first invalid field, or to the
 *   form message when the error is not about one field
 * - the message is a live region, so screen readers announce the outcome
 */

export function useFocusOnResult(state: FormState, formRef: React.RefObject<HTMLFormElement | null>, messageRef: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (state.status === "idle") return;
    const firstField = state.fieldErrors ? Object.keys(state.fieldErrors)[0] : undefined;
    const el = firstField ? formRef.current?.querySelector<HTMLElement>(`[name="${CSS.escape(firstField)}"]`) : null;
    if (el) el.focus();
    else messageRef.current?.focus();
  }, [state, formRef, messageRef]);
}

export function FormMessage({ state, messageRef, successTitle }: { state: FormState; messageRef: React.RefObject<HTMLDivElement | null>; successTitle?: string }) {
  const show = state.message && state.status !== "idle";
  return (
    <div ref={messageRef} tabIndex={-1} className="focus:outline-none" aria-live="polite">
      {show ? (
        <Alert tone={state.status === "success" ? "success" : "error"} title={state.status === "success" ? successTitle : undefined} className="mb-4">
          {state.message}
        </Alert>
      ) : state.status === "error" && state.fieldErrors ? (
        <p className="sr-only">Please correct the highlighted fields.</p>
      ) : null}
    </div>
  );
}

export function SubmitButton({ children, variant = "primary", className, pendingLabel, name, value }: { children: ReactNode; variant?: ButtonVariant; className?: string; pendingLabel?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size="lg" loading={pending} className={cn("w-full sm:w-auto", className)} name={name} value={value}>
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}

type TextFieldProps = {
  name: string;
  label: ReactNode;
  state: FormState;
  hint?: ReactNode;
  required?: boolean;
  defaultValue?: string;
  multiline?: boolean;
  rows?: number;
  className?: string;
} & Omit<ComponentProps<"input">, "name" | "defaultValue" | "className">;

/** A unique id per field instance: two forms on one page may share field names (D-071). */
function useFieldId(name: string): string {
  return `f-${name}-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

export function TextField({ name, label, state, hint, required, defaultValue, multiline, rows, className, id, ...rest }: TextFieldProps) {
  const autoId = useFieldId(name);
  const fieldId = id ?? autoId;
  const echoed = state.values?.[name];
  const value = typeof echoed === "string" ? echoed : defaultValue;
  return (
    <FormField id={fieldId} label={label} hint={hint} error={state.fieldErrors?.[name]} required={required} className={className}>
      {(a11y) =>
        multiline ? (
          <Textarea key={`${name}-${state.status}-${value ?? ""}`} {...a11y} name={name} rows={rows ?? 4} defaultValue={value} maxLength={rest.maxLength} placeholder={rest.placeholder} />
        ) : (
          <Input key={`${name}-${state.status}-${value ?? ""}`} {...a11y} {...rest} name={name} defaultValue={value} />
        )
      }
    </FormField>
  );
}

/** Password input with a show/hide toggle. Never pre-filled from server state. */
export function PasswordField({ name, label, state, hint, autoComplete, required = true }: { name: string; label: ReactNode; state: FormState; hint?: ReactNode; autoComplete: "current-password" | "new-password"; required?: boolean }) {
  const [visible, setVisible] = useState(false);
  const id = useFieldId(name);
  return (
    <FormField id={id} label={label} hint={hint} error={state.fieldErrors?.[name]} required={required}>
      {(a11y) => (
        <div className="relative">
          <Input {...a11y} name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} className="pr-12" spellCheck={false} autoCapitalize="none" />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-control text-muted-strong hover:text-heading focus-visible:outline-2 focus-visible:outline-brand-500"
            aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible}
            aria-controls={id}
          >
            {visible ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
          </button>
        </div>
      )}
    </FormField>
  );
}

/** Character counter for a text field (announced politely, only near the limit). */
export function useCounter(max: number, initial = "") {
  const [length, setLength] = useState(initial.length);
  const counter = (
    <p className={cn("text-right text-xs", length > max ? "text-danger-fg" : "text-muted-strong")} aria-live={length > max * 0.9 ? "polite" : "off"}>
      {length}/{max}
    </p>
  );
  return { counter, onInput: (e: React.FormEvent<HTMLInputElement | HTMLTextAreaElement>) => setLength(e.currentTarget.value.length) };
}

export function useFormRefs() {
  return { formRef: useRef<HTMLFormElement>(null), messageRef: useRef<HTMLDivElement>(null) };
}
