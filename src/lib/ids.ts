import { randomInt } from "node:crypto";

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

export const PUBLIC_ID_LENGTH = 12;
export const PUBLIC_ID_PATTERN = /^[0-9A-Za-z]{12}$/;

/**
 * Random public identifier (e.g. coupon offerId used in `?offer=`).
 * 62^12 ≈ 3.2e21 possibilities; uniqueness is still enforced by a unique index.
 * Uses crypto.randomInt, which is uniform (no modulo bias).
 */
export function generatePublicId(): string {
  let id = "";
  for (let i = 0; i < PUBLIC_ID_LENGTH; i++) id += BASE62[randomInt(62)];
  return id;
}

/** Validates an untrusted public ID (e.g. from a query string) before any DB lookup. */
export function isValidPublicId(value: unknown): value is string {
  return typeof value === "string" && PUBLIC_ID_PATTERN.test(value);
}
