"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, FormField, Input, Radio, Select, Textarea } from "@/components/ui/form";
import { ToastProvider, useToast } from "@/components/ui/toast";

export function DialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Open dialog
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Sample dialog">
        <p className="text-sm text-muted-strong">
          Focus stays inside while open. Esc, the close button or a click on the backdrop closes it, and focus returns to
          the button that opened it.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => setOpen(false)}>Confirm</Button>
        </div>
      </Dialog>
    </>
  );
}

function ToastButtons() {
  const toast = useToast();
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => toast("Sample information message")}>
        Info toast
      </Button>
      <Button variant="secondary" onClick={() => toast("Sample success message", "success")}>
        Success toast
      </Button>
      <Button variant="secondary" onClick={() => toast("Sample error message", "error")}>
        Error toast
      </Button>
    </div>
  );
}

export function ToastDemo() {
  return (
    <ToastProvider>
      <ToastButtons />
    </ToastProvider>
  );
}

export function FormDemo() {
  const [email, setEmail] = useState("not-an-email");
  const invalid = email.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  return (
    <form className="grid max-w-xl gap-5" onSubmit={(e) => e.preventDefault()} noValidate>
      <FormField id="demo-name" label="Display name" hint="Shown next to your submissions." required>
        {(a11y) => <Input {...a11y} autoComplete="nickname" />}
      </FormField>
      <FormField id="demo-email" label="Email" error={invalid ? "Enter an email address like name@example.com." : undefined}>
        {(a11y) => <Input {...a11y} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
      </FormField>
      <FormField id="demo-type" label="Offer type">
        {(a11y) => (
          <Select {...a11y} defaultValue="code">
            <option value="code">Coupon code</option>
            <option value="deal">Deal (no code)</option>
          </Select>
        )}
      </FormField>
      <FormField id="demo-notes" label="Notes" hint="Optional.">
        {(a11y) => <Textarea {...a11y} />}
      </FormField>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium text-heading">Applies to</legend>
        <Radio name="demo-applies" value="all" label="Sitewide" defaultChecked />
        <Radio name="demo-applies" value="some" label="Selected items" />
      </fieldset>
      <Checkbox label="I tested this code myself" hint="Required for code submissions." />
      <div className="flex gap-2">
        <Button type="submit">Submit</Button>
        <Button type="button" loading>
          Saving
        </Button>
        <Button type="button" disabled variant="secondary">
          Disabled
        </Button>
      </div>
    </form>
  );
}
