/** Result of an account or community form action (shared with Client Components). */
export type FormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Values echoed back after an error, so the form keeps them. Never passwords. */
  values?: Record<string, string | string[]>;
};

export const IDLE: FormState = { status: "idle" };
