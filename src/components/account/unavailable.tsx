import type { AccountsAvailability } from "@/lib/auth/readiness";
import { Alert } from "@/components/ui/alert";

/** Shown instead of a form when accounts cannot be used yet. Never shows configuration details. */
export function AccountsUnavailable({ availability }: { availability: Extract<AccountsAvailability, { ok: false }> }) {
  return (
    <Alert tone="info" title="Accounts are not available yet">
      {availability.reason === "email"
        ? "Sign-up and sign-in open once account emails can be sent. Please check back soon."
        : "Sign-up and sign-in open soon. Please check back later."}
    </Alert>
  );
}
