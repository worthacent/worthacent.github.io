import type { FormState } from "@/features/accounts/form-state";

/**
 * Results of the two-factor setup forms (shared with Client Components).
 * The setup key and recovery codes travel to the account holder's browser
 * once, in the action response; they are never logged, stored in plain text
 * or put in a URL.
 */
export type SetupStartState = FormState & { setup?: { key: string; uri: string; backupCodes: string[] } };
export type RecoveryCodesState = FormState & { backupCodes?: string[] };
