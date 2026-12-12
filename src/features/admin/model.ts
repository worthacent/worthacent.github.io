import "server-only";
import { z } from "zod";
import { dateSchema, objectIdSchema, userRefSchema } from "@/lib/db/model-helpers";

/** Append-only record of administrative actions (§23 Audit Logs). */
export const auditLogDocSchema = z
  .object({
    _id: objectIdSchema,
    actorId: userRefSchema,
    action: z.string().regex(/^[a-z0-9_.]{1,80}$/),
    entity: z.string().regex(/^[a-z0-9_]{1,40}$/),
    entityId: z.string().min(1).max(64),
    before: z.record(z.string(), z.unknown()).optional(),
    after: z.record(z.string(), z.unknown()).optional(),
    createdAt: dateSchema,
  })
  .strict();

export type AuditLogDoc = z.infer<typeof auditLogDocSchema>;

/** Internal-path redirects managed in admin (§23 SEO). Destinations are internal paths only. */
export const INTERNAL_PATH_PATTERN = /^\/(?!\/)[A-Za-z0-9\-._~!$&'()*+,;=:@%/]*$/;

export const redirectDocSchema = z
  .object({
    _id: objectIdSchema,
    fromPath: z.string().max(300).regex(INTERNAL_PATH_PATTERN),
    toPath: z.string().max(300).regex(INTERNAL_PATH_PATTERN),
    statusCode: z.union([z.literal(301), z.literal(308)]),
    active: z.boolean(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict()
  .refine((r) => r.fromPath !== r.toPath, { message: "fromPath and toPath must differ", path: ["toPath"] });

export type RedirectDoc = z.infer<typeof redirectDocSchema>;

/** Key/value settings documents, keyed by string _id (e.g. "verification_rules"). */
export type SettingsDoc = { _id: string; value: Record<string, unknown>; createdAt: Date; updatedAt: Date };

/** Fixed-window rate-limit counters. _id = "<hashed key>:<window start ms>". */
export type RateLimitDoc = { _id: string; count: number; expiresAt: Date };
