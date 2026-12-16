import "server-only";
import { z } from "zod";
import { dateSchema, objectIdSchema } from "@/lib/db/model-helpers";

export const NOTIFICATION_TYPES = [
  "submission_approved",
  "submission_rejected",
  "review_approved",
  "review_rejected",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Deleted automatically 180 days after creation (TTL index). */
export const NOTIFICATION_RETENTION_DAYS = 180;

/** In-site notices about the user's own contributions (no email, no tracking). */
export const notificationDocSchema = z
  .object({
    _id: objectIdSchema,
    userId: objectIdSchema,
    type: z.enum(NOTIFICATION_TYPES),
    title: z.string().min(1).max(160),
    body: z.string().max(1000).optional(),
    href: z.string().startsWith("/").max(300).optional(),
    readAt: dateSchema.optional(),
    createdAt: dateSchema,
  })
  .strict();

export type NotificationDoc = z.infer<typeof notificationDocSchema>;
