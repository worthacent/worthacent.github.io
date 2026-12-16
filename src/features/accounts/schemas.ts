import { z } from "zod";

/**
 * Account form rules, shared by the browser (instant feedback) and the server
 * (authoritative). Nothing here imports server code.
 */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;
export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 40;

/** A short list of the most common passwords of 10+ characters, rejected outright. */
const COMMON_PASSWORDS = new Set([
  "1234567890", "0123456789", "0987654321", "1111111111", "1234512345", "qwertyuiop", "password12", "password123",
  "password1234", "passw0rd123", "iloveyou12", "qwerty1234", "qwerty12345", "1q2w3e4r5t", "1qaz2wsx3edc", "abcdefghij",
  "abc1234567", "letmein123", "welcome123", "admin12345", "football12", "baseball12", "princess12", "sunshine12",
  "worthacent", "worthacent1", "worthacent123",
]);

/** Names that could pass for staff or for the site itself. */
const RESERVED_NAME = /\b(?:admin|administrator|moderator|mod|staff|support|official|worth\s*a\s*cent|worthacent|system|root)\b/i;

export function passwordProblem(password: string, context: { email?: string; name?: string } = {}): string | undefined {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower) || /^(.)\1+$/.test(password)) return "This password is too common. Choose something harder to guess.";
  const local = context.email?.split("@")[0]?.toLowerCase();
  if ((context.email && lower === context.email.toLowerCase()) || (local && local.length >= 4 && lower === local)) {
    return "Your password must not be your email address.";
  }
  return undefined;
}

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email addresses are at most 254 characters.")
  .pipe(z.email({ error: "Enter a valid email address." }));

export const displayNameSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(DISPLAY_NAME_MIN, `Use at least ${DISPLAY_NAME_MIN} characters.`)
      .max(DISPLAY_NAME_MAX, `Use at most ${DISPLAY_NAME_MAX} characters.`)
      .regex(/^[\p{L}\p{N}][\p{L}\p{N} .'_-]*$/u, "Use letters, numbers, spaces, and . ' _ - only.")
      .refine((v) => !v.includes("@"), "Do not use an email address as your display name.")
      .refine((v) => !RESERVED_NAME.test(v), "This name is reserved. Choose another."),
  );

const passwordField = z.string().max(PASSWORD_MAX * 4, "That password is too long.");

export const registerSchema = z
  .object({ name: displayNameSchema, email: emailSchema, password: passwordField })
  .superRefine((v, ctx) => {
    const problem = passwordProblem(v.password, { email: v.email, name: v.name });
    if (problem) ctx.addIssue({ code: "custom", path: ["password"], message: problem });
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(PASSWORD_MAX * 4),
  remember: z.boolean(),
});

export const forgotSchema = z.object({ email: emailSchema });

export const tokenSchema = z.string().trim().min(16).max(2048).regex(/^[A-Za-z0-9._~-]+$/);

export const resetSchema = z
  .object({ token: tokenSchema, password: passwordField, confirm: passwordField })
  .superRefine((v, ctx) => {
    const problem = passwordProblem(v.password);
    if (problem) ctx.addIssue({ code: "custom", path: ["password"], message: problem });
    else if (v.password !== v.confirm) ctx.addIssue({ code: "custom", path: ["confirm"], message: "The passwords do not match." });
  });

export const changePasswordSchema = z
  .object({ current: z.string().min(1, "Enter your current password.").max(PASSWORD_MAX * 4), password: passwordField, confirm: passwordField })
  .superRefine((v, ctx) => {
    const problem = passwordProblem(v.password);
    if (problem) ctx.addIssue({ code: "custom", path: ["password"], message: problem });
    else if (v.password !== v.confirm) ctx.addIssue({ code: "custom", path: ["confirm"], message: "The passwords do not match." });
    else if (v.password === v.current) ctx.addIssue({ code: "custom", path: ["password"], message: "Choose a password you have not used here." });
  });

export const profileSchema = z.object({ name: displayNameSchema });

export const deleteAccountSchema = z.object({
  password: z.string().min(1, "Enter your password to confirm.").max(PASSWORD_MAX * 4),
  confirm: z.literal("DELETE", { error: "Type DELETE to confirm." }),
});

/** Internal paths only, for ?next= after sign-in. Anything else falls back to /account/. */
export function safeNextPath(value: unknown, fallback = "/account/"): string {
  if (typeof value !== "string" || value.length > 300) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\\]/.test(value)) return fallback;
  if (value.startsWith("/login") || value.startsWith("/register") || value.startsWith("/reset-password")) return fallback;
  return value;
}

/** Field errors keyed by field name: the first message per field. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
