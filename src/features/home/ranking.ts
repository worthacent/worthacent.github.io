/**
 * "Today's best coupons" ranking (Q-5, D-044). Pure and unit-tested.
 *
 * 1. Admin-pinned offers come first, in the configured order.
 * 2. Every other candidate is placed in a GROUP by what its value means:
 *    percent, fixed (per currency), free shipping, BOGO, other.
 * 3. Within a group, a score combines: value rank (compared only with offers of
 *    the same unit), recency of the last successful verification, restriction
 *    penalties (minimum spend, specific products, eligibility limits) and a
 *    small bonus for staff-featured offers. Weights are configurable.
 * 4. Groups are merged ROUND-ROBIN in the configured group order. A percentage
 *    is therefore never compared with a dollar amount: there is no common basis
 *    without the cart total, which we do not know.
 * 5. At most one offer per store.
 */

export type RankingGroupName = "percent" | "fixed" | "free_shipping" | "bogo" | "other";

export type RankCandidate = {
  key: string;
  storeKey: string;
  offerType: string;
  discount?: { unit: "percent"; value: number } | { unit: "amount"; amountMinor: number; currency: string };
  hasMinSpend: boolean;
  appliesTo: "storewide" | "specific" | "unknown";
  hasEligibility: boolean;
  /** ms since epoch of the last successful trusted verification. */
  lastSuccessAt?: number;
  featured: boolean;
};

export type RankingConfig = {
  groupOrder: readonly RankingGroupName[];
  weights: { value: number; recency: number; restrictions: number; featured: number };
  staleAfterDays: number;
};

const DAY_MS = 86_400_000;

/** Group key. Fixed amounts are grouped per currency ("fixed:USD"). */
export function rankingGroup(c: Pick<RankCandidate, "offerType" | "discount">): { base: RankingGroupName; key: string } {
  if (c.discount?.unit === "percent") return { base: "percent", key: "percent" };
  if (c.discount?.unit === "amount") return { base: "fixed", key: `fixed:${c.discount.currency}` };
  if (c.offerType === "free_shipping") return { base: "free_shipping", key: "free_shipping" };
  if (c.offerType === "bogo") return { base: "bogo", key: "bogo" };
  return { base: "other", key: "other" };
}

function magnitude(c: RankCandidate): number {
  if (c.discount?.unit === "percent") return c.discount.value;
  if (c.discount?.unit === "amount") return c.discount.amountMinor;
  return 0; // Free shipping, BOGO and others have no comparable magnitude.
}

/**
 * 0..1: value relative to the largest value in the group (20% vs 25% = 0.8 vs
 * 1), so a small difference stays small. Equal values score equally; groups
 * without a magnitude (free shipping, BOGO) all score 1.
 */
function valueScores(group: RankCandidate[]): Map<string, number> {
  const max = Math.max(0, ...group.map(magnitude));
  const out = new Map<string, number>();
  for (const c of group) out.set(c.key, max > 0 ? magnitude(c) / max : 1);
  return out;
}

export function restrictionPenalty(c: Pick<RankCandidate, "hasMinSpend" | "appliesTo" | "hasEligibility">): number {
  return Math.min(1, (c.hasMinSpend ? 0.5 : 0) + (c.appliesTo === "specific" ? 0.3 : 0) + (c.hasEligibility ? 0.2 : 0));
}

export function recencyScore(lastSuccessAt: number | undefined, now: number, staleAfterDays: number): number {
  if (lastSuccessAt === undefined) return 0;
  const ageDays = Math.max(0, (now - lastSuccessAt) / DAY_MS);
  return Math.max(0, 1 - ageDays / staleAfterDays);
}

/** Candidates of ONE group, best first. Exported for tests. */
export function rankWithinGroup(group: RankCandidate[], config: RankingConfig, now: number): RankCandidate[] {
  const values = valueScores(group);
  const w = config.weights;
  const score = (c: RankCandidate) =>
    w.value * (values.get(c.key) ?? 0) +
    w.recency * recencyScore(c.lastSuccessAt, now, config.staleAfterDays) -
    w.restrictions * restrictionPenalty(c) +
    w.featured * (c.featured ? 1 : 0);
  return [...group].sort(
    (a, b) => score(b) - score(a) || (b.lastSuccessAt ?? 0) - (a.lastSuccessAt ?? 0) || a.key.localeCompare(b.key),
  );
}

export function rankOffers(
  candidates: RankCandidate[],
  pinned: RankCandidate[],
  config: RankingConfig,
  options: { limit: number; now: number; onePerStore?: boolean },
): RankCandidate[] {
  const onePerStore = options.onePerStore ?? true;
  const out: RankCandidate[] = [];
  const usedStores = new Set<string>();
  const usedKeys = new Set<string>();
  const take = (c: RankCandidate) => {
    if (out.length >= options.limit || usedKeys.has(c.key)) return false;
    if (onePerStore && usedStores.has(c.storeKey)) return false;
    out.push(c);
    usedKeys.add(c.key);
    usedStores.add(c.storeKey);
    return true;
  };

  for (const p of pinned) take(p);

  // Build ranked queues per group, in the configured order (fixed subgroups by currency, alphabetical).
  const byKey = new Map<string, { base: RankingGroupName; items: RankCandidate[] }>();
  for (const c of candidates) {
    const g = rankingGroup(c);
    const entry = byKey.get(g.key) ?? { base: g.base, items: [] };
    entry.items.push(c);
    byKey.set(g.key, entry);
  }
  const queues: RankCandidate[][] = [];
  for (const base of config.groupOrder) {
    const keys = [...byKey.keys()].filter((k) => byKey.get(k)!.base === base).sort();
    for (const k of keys) queues.push(rankWithinGroup(byKey.get(k)!.items, config, options.now));
  }

  // Round-robin: one from each group per pass, skipping stores already shown.
  const cursors = queues.map(() => 0);
  let progressed = true;
  while (out.length < options.limit && progressed) {
    progressed = false;
    for (let q = 0; q < queues.length && out.length < options.limit; q++) {
      while (cursors[q] < queues[q].length) {
        const c = queues[q][cursors[q]++];
        if (take(c)) {
          progressed = true;
          break;
        }
      }
    }
  }
  return out;
}
