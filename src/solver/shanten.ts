// Shanten: how many tiles away a hand is from ready (0 = ready, −1 = complete), for 16/17-tile
// Filipino hands (5 báhay + eye) and siete pares. Used by the AI, never for legality (the exact
// solver decides wins).
//
// Standard: shanten = 2·(5 − M) − T − P, where M = sets (exposed + concealed), T = partial sets
// (pairs used as partials, two-sided, edge and closed shapes) with M + T ≤ 5, and P = 1 if an
// eye candidate is set aside. Each suit is decomposed separately and memoized, then combined.
// Jokers: a wild tile is always at least as good as the best natural draw, so each joker lowers
// shanten by exactly one (down to −1).

import { PLAYABLE_SLOTS } from './counts';

interface Block {
  m: number;
  t: number;
  p: number; // 0 or 1
}

const suitMemo = new Map<string, Block[]>();

/** All Pareto-useful (m, t, p) for one suit's 9 counts (or the 7 honors, which cannot chow). */
function suitBlocks(counts: number[], honors: boolean): Block[] {
  const key = (honors ? 'h' : 's') + counts.join('');
  const hit = suitMemo.get(key);
  if (hit) return hit;
  const found = new Map<string, Block>();
  const c = [...counts];
  const n = c.length;

  const walk = (i: number, m: number, t: number, p: number) => {
    while (i < n && c[i] === 0) i++;
    if (i >= n) {
      const k = `${m},${t},${p}`;
      if (!found.has(k)) found.set(k, { m, t, p });
      return;
    }
    // pung
    if (c[i]! >= 3) {
      c[i]! -= 3;
      walk(i, m + 1, t, p);
      c[i]! += 3;
    }
    // chow
    if (!honors && i + 2 < n && c[i + 1]! > 0 && c[i + 2]! > 0) {
      c[i]!--; c[i + 1]!--; c[i + 2]!--;
      walk(i, m + 1, t, p);
      c[i]!++; c[i + 1]!++; c[i + 2]!++;
    }
    // pair: as the eye, or as a partial
    if (c[i]! >= 2) {
      c[i]! -= 2;
      if (p === 0) walk(i, m, t, 1);
      walk(i, m, t + 1, p);
      c[i]! += 2;
    }
    if (!honors) {
      // two-sided / edge partial (i, i+1)
      if (i + 1 < n && c[i + 1]! > 0) {
        c[i]!--; c[i + 1]!--;
        walk(i, m, t + 1, p);
        c[i]!++; c[i + 1]!++;
      }
      // closed partial (i, i+2)
      if (i + 2 < n && c[i + 2]! > 0) {
        c[i]!--; c[i + 2]!--;
        walk(i, m, t + 1, p);
        c[i]!++; c[i + 2]!++;
      }
    }
    // leave tile i isolated
    c[i]!--;
    walk(i, m, t, p);
    c[i]!++;
  };
  walk(0, 0, 0, 0);

  // keep only blocks not dominated by another with the same p
  const all = [...found.values()];
  const kept = all.filter((a) => !all.some((b) => b !== a && b.p === a.p && b.m >= a.m && b.t >= a.t && (b.m > a.m || b.t > a.t)));
  if (suitMemo.size > 200_000) suitMemo.clear();
  suitMemo.set(key, kept);
  return kept;
}

export const SETS_NEEDED = 5;

export function standardShanten(counts: readonly number[], jokers: number, exposedSets: number): number {
  const parts: number[][] = [counts.slice(0, 9), counts.slice(9, 18), counts.slice(18, 27)];
  const honors = counts.slice(27, PLAYABLE_SLOTS);
  let combos: Block[] = [{ m: 0, t: 0, p: 0 }];
  const merge = (blocks: Block[]) => {
    const next = new Map<string, Block>();
    for (const a of combos) {
      for (const b of blocks) {
        if (a.p + b.p > 1) continue;
        const r = { m: a.m + b.m, t: a.t + b.t, p: a.p + b.p };
        const k = `${r.m},${r.t},${r.p}`;
        if (!next.has(k)) next.set(k, r);
      }
    }
    combos = [...next.values()];
  };
  for (const part of parts) merge(suitBlocks(part, false));
  if (honors.some((x) => x > 0)) merge(suitBlocks(honors, true));

  let best = Infinity;
  for (const { m, t, p } of combos) {
    const M = m + exposedSets;
    if (M > SETS_NEEDED) continue;
    const T = Math.min(t, SETS_NEEDED - M);
    best = Math.min(best, 2 * (SETS_NEEDED - M) - T - p);
  }
  return Math.max(-1, best - jokers);
}

export interface SieteParesShantenRules {
  enabled: boolean;
  setType: 'any' | 'pung';
  quadAsTwoPairs: 'concealedUndeclared' | 'never';
}

/** Approximate shanten for 7 pairs + 1 báhay. Infinity when the shape is impossible. */
export function sieteParesShanten(counts: readonly number[], jokers: number, exposed: { type: string }[], rules: SieteParesShantenRules): number {
  if (!rules.enabled || exposed.length > 1) return Infinity;
  if (exposed.length === 1 && (exposed[0]!.type === 'beauty' || exposed[0]!.type === 'news')) return Infinity;
  if (exposed.length === 1 && rules.setType === 'pung' && exposed[0]!.type === 'chow') return Infinity;
  const pairsOf = (c: readonly number[]) =>
    c.reduce((n, x) => n + (rules.quadAsTwoPairs === 'concealedUndeclared' ? Math.floor(x / 2) : Math.min(1, Math.floor(x / 2))), 0);

  const options: number[] = [];
  if (exposed.length === 1) {
    options.push(7 - Math.min(7, pairsOf(counts)) - 1);
  } else {
    // no báhay yet: 1 more tile if a spare pair or a chow partial is left over, otherwise 2
    const pairs = pairsOf(counts);
    const left = counts.map((x) => (rules.quadAsTwoPairs === 'concealedUndeclared' ? x % 2 : x >= 2 ? x - 2 : x));
    let partial = pairs > 7;
    if (!partial && rules.setType === 'any') {
      for (let k = 0; k < 27 && !partial; k++) {
        if (!left[k]) continue;
        const sameSuit = (o: number) => o < 27 && Math.floor(o / 9) === Math.floor(k / 9);
        partial = [k + 1, k + 2].some((o) => sameSuit(o) && left[o]! > 0);
      }
    }
    options.push(7 - Math.min(7, pairs) + (partial ? 1 : 2) - 1);
    // a triplet as the báhay
    for (let k = 0; k < counts.length; k++) {
      if (counts[k]! >= 3) {
        const rest = [...counts];
        rest[k]! -= 3;
        options.push(7 - Math.min(7, pairsOf(rest)) - 1);
      }
    }
    // a chow as the báhay (any-type tables)
    if (rules.setType === 'any') {
      for (let k = 0; k < 27; k++) {
        if (k % 9 > 6 || !counts[k] || !counts[k + 1] || !counts[k + 2]) continue;
        const rest = [...counts];
        rest[k]!--; rest[k + 1]!--; rest[k + 2]!--;
        options.push(7 - Math.min(7, pairsOf(rest)) - 1);
      }
    }
  }
  return Math.max(-1, Math.min(...options) - jokers);
}
