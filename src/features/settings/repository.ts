import "server-only";
import type { Db } from "mongodb";
import { col } from "@/lib/db/collections";
import {
  DEFAULT_VERIFICATION_RULES,
  verificationRulesSchema,
  type VerificationRules,
} from "@/features/verification/model";

export const VERIFICATION_RULES_KEY = "verification_rules";

/**
 * Reads the admin-editable verification thresholds.
 * Falls back to the approved defaults if the document is missing or invalid,
 * so a bad edit can never break public pages.
 */
export async function getVerificationRules(db: Db): Promise<VerificationRules> {
  const doc = await col(db, "settings").findOne({ _id: VERIFICATION_RULES_KEY });
  const parsed = verificationRulesSchema.safeParse(doc?.value);
  return parsed.success ? parsed.data : { ...DEFAULT_VERIFICATION_RULES };
}

/**
 * Validates and saves new thresholds. Callers must enforce admin authorization
 * and write an audit log (Phase 8 admin service).
 */
export async function saveVerificationRules(db: Db, rules: VerificationRules, now = new Date()): Promise<VerificationRules> {
  const value = verificationRulesSchema.parse(rules);
  await col(db, "settings").updateOne(
    { _id: VERIFICATION_RULES_KEY },
    { $set: { value, updatedAt: now }, $setOnInsert: { createdAt: now } },
    { upsert: true },
  );
  return value;
}
