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

/** The rules and the version they were saved at (admin version check, Phase 8D). */
export async function getVerificationRulesDoc(db: Db): Promise<{ rules: VerificationRules; updatedAt: Date | null; valid: boolean }> {
  const doc = await col(db, "settings").findOne({ _id: VERIFICATION_RULES_KEY });
  const parsed = verificationRulesSchema.safeParse(doc?.value);
  return { rules: parsed.success ? parsed.data : { ...DEFAULT_VERIFICATION_RULES }, updatedAt: doc?.updatedAt ?? null, valid: !doc || parsed.success };
}

/** Saves only over the version the form loaded (`expected` null = no document yet). False on a conflict. */
export async function saveVerificationRulesIfUnchanged(db: Db, rules: VerificationRules, expected: Date | null, now = new Date()): Promise<boolean> {
  const value = verificationRulesSchema.parse(rules);
  if (expected) {
    const r = await col(db, "settings").updateOne({ _id: VERIFICATION_RULES_KEY, updatedAt: expected }, { $set: { value, updatedAt: now } });
    return r.matchedCount === 1;
  }
  try {
    await col(db, "settings").insertOne({ _id: VERIFICATION_RULES_KEY, value, createdAt: now, updatedAt: now });
    return true;
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return false;
    throw err;
  }
}
