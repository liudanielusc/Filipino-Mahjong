// Joker-aware hand solver (docs/ARCHITECTURE.md §4).
//
// A hand is described by the kinds of its natural concealed tiles, how many jokers it holds, and its
// exposed melds. Exposed melds are fixed. The concealed part must supply the rest:
//   standard     (5 − exposed) báhay + 1 eye
//   siete pares  7 pairs + 1 báhay (the báhay may be the single exposed meld)
// A win is decided only by finding a real decomposition. Tile count alone never qualifies.
//
// Jokers are a wildcard count J. Each joker may stand for any kind inside the substitution scope
// ('suited', or 'playable' for Visayan honors), including its own kind. Honors never form chows.

import { type Kind, isSuited } from '../rules/catalog';
import { type SubstScope, canSubstitute, sumCounts, toCounts } from './counts';

export type ExposedType = 'chow' | 'pung' | 'kang' | 'secret' | 'sagasa' | 'beauty' | 'news';

export interface ExposedSummary {
  type: ExposedType;
  kinds: Kind[];
}

/** A set formed from concealed tiles. `kinds[i]` is what slot i represents; null = an all-joker set. */
export interface SetPart {
  type: 'chow' | 'pung';
  kinds: (Kind | null)[];
  jokers: boolean[];
}

/** A pair. `kind` null = two jokers. `jokers` = how many of the two tiles are jokers. */
export interface PairPart {
  kind: Kind | null;
  jokers: number;
}

export interface Reading {
  shape: 'standard' | 'sietePares';
  sets: SetPart[]; // concealed báhay (standard: 5 − exposed; siete pares: 0 or 1)
  pairs: PairPart[]; // standard: [eye]; siete pares: 7 pairs
  exposed: ExposedSummary[];
}

export interface SolverRules {
  scope: SubstScope;
  sietePares: {
    enabled: boolean;
    setType: 'any' | 'pung';
    quadAsTwoPairs: 'concealedUndeclared' | 'never';
    maxExposedMelds: number;
  };
  /** When false, jokers count only as their natural kind inside siete pares. */
  jokersInSietePares: boolean;
}

export interface HandInput {
  naturals: readonly Kind[];
  jokers: number;
  /** Needed to turn jokers back into naturals where wild use is not allowed. */
  jokerKind?: Kind;
  exposed: readonly ExposedSummary[];
}

export const BAHAY_PER_HAND = 5;

// ---------------------------------------------------------------- boolean search (memoized)

const memo = new Map<string, boolean>();
const MEMO_LIMIT = 400_000;

function firstNonZero(c: readonly number[]): number {
  for (let i = 0; i < c.length; i++) if (c[i]! > 0) return i;
  return -1;
}

/** Chow candidates containing `k` as the lowest natural: [base, assignment per slot] combos. */
function* chowOptions(c: readonly number[], k: Kind, J: number, scope: SubstScope): Generator<{ base: Kind; jokerSlots: boolean[] }> {
  if (!isSuited(k)) return;
  const r = k % 9;
  for (const start of [r - 2, r - 1, r]) {
    if (start < 0 || start > 6) continue;
    const base = k - r + start;
    const others = [0, 1, 2].filter((i) => base + i !== k);
    // Each other slot: below k it must be a joker (nothing natural is left below k); above k it may
    // be natural (if available) or a joker.
    const choices = others.map((i) => {
      const p = base + i;
      const opts: boolean[] = [];
      if (p > k && c[p]! > 0) opts.push(false);
      if (canSubstitute(p, scope)) opts.push(true);
      return opts;
    });
    for (const a of choices[0]!) {
      for (const b of choices[1]!) {
        const jokerSlots = [false, false, false];
        jokerSlots[others[0]!] = a;
        jokerSlots[others[1]!] = b;
        const need = (a ? 1 : 0) + (b ? 1 : 0);
        if (need <= J) yield { base, jokerSlots };
      }
    }
  }
}

function canFormSets(c: number[], J: number, n: number, scope: SubstScope): boolean {
  const k = firstNonZero(c);
  if (k < 0) return J === 3 * n;
  if (n === 0) return false;
  const key = `${c.join('')}|${J}|${n}|${scope}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;

  let ok = false;
  for (let use = Math.min(c[k]!, 3); use >= 1 && !ok; use--) {
    const need = 3 - use;
    if (need > J || (need > 0 && !canSubstitute(k, scope))) continue;
    c[k]! -= use;
    ok = canFormSets(c, J - need, n - 1, scope);
    c[k]! += use;
  }
  if (!ok) {
    for (const { base, jokerSlots } of chowOptions(c, k, J, scope)) {
      const naturals = [0, 1, 2].filter((i) => !jokerSlots[i]).map((i) => base + i);
      naturals.forEach((p) => c[p]!--);
      ok = canFormSets(c, J - jokerSlots.filter(Boolean).length, n - 1, scope);
      naturals.forEach((p) => c[p]!++);
      if (ok) break;
    }
  }
  if (memo.size > MEMO_LIMIT) memo.clear();
  memo.set(key, ok);
  return ok;
}

function canCompleteStandard(c: number[], J: number, n: number, scope: SubstScope): boolean {
  if (n < 0 || sumCounts(c) + J !== 3 * n + 2) return false;
  for (let k = 0; k < c.length; k++) {
    if (c[k]! >= 2) {
      c[k]! -= 2;
      const ok = canFormSets(c, J, n, scope);
      c[k]! += 2;
      if (ok) return true;
    }
  }
  if (J >= 1) {
    for (let k = 0; k < c.length; k++) {
      if (c[k]! >= 1 && canSubstitute(k, scope)) {
        c[k]! -= 1;
        const ok = canFormSets(c, J - 1, n, scope);
        c[k]! += 1;
        if (ok) return true;
      }
    }
  }
  return J >= 2 && canFormSets(c, J - 2, n, scope);
}

// ---------------------------------------------------------------- enumeration (for scoring)

function enumerateSets(c: number[], J: number, n: number, scope: SubstScope): SetPart[][] {
  const k = firstNonZero(c);
  if (k < 0) {
    if (J !== 3 * n) return [];
    return [Array.from({ length: n }, () => ({ type: 'pung' as const, kinds: [null, null, null], jokers: [true, true, true] }))];
  }
  if (n === 0) return [];
  const out: SetPart[][] = [];
  for (let use = Math.min(c[k]!, 3); use >= 1; use--) {
    const need = 3 - use;
    if (need > J || (need > 0 && !canSubstitute(k, scope))) continue;
    c[k]! -= use;
    if (canFormSets(c, J - need, n - 1, scope)) {
      const part: SetPart = { type: 'pung', kinds: [k, k, k], jokers: [0, 1, 2].map((i) => i >= use) };
      for (const rest of enumerateSets(c, J - need, n - 1, scope)) out.push([part, ...rest]);
    }
    c[k]! += use;
  }
  for (const { base, jokerSlots } of chowOptions(c, k, J, scope)) {
    const naturals = [0, 1, 2].filter((i) => !jokerSlots[i]).map((i) => base + i);
    const used = jokerSlots.filter(Boolean).length;
    naturals.forEach((p) => c[p]!--);
    if (canFormSets(c, J - used, n - 1, scope)) {
      const part: SetPart = { type: 'chow', kinds: [base, base + 1, base + 2], jokers: jokerSlots };
      for (const rest of enumerateSets(c, J - used, n - 1, scope)) out.push([part, ...rest]);
    }
    naturals.forEach((p) => c[p]!++);
  }
  return out;
}

function standardReadings(c: number[], J: number, exposed: readonly ExposedSummary[], scope: SubstScope): Reading[] {
  const n = BAHAY_PER_HAND - exposed.length;
  if (n < 0 || sumCounts(c) + J !== 3 * n + 2) return [];
  const out: Reading[] = [];
  const push = (eye: PairPart, cc: number[], jj: number) => {
    for (const sets of enumerateSets(cc, jj, n, scope)) out.push({ shape: 'standard', sets, pairs: [eye], exposed: [...exposed] });
  };
  for (let k = 0; k < c.length; k++) {
    if (c[k]! >= 2) {
      c[k]! -= 2;
      push({ kind: k, jokers: 0 }, c, J);
      c[k]! += 2;
    }
    if (c[k]! >= 1 && J >= 1 && canSubstitute(k, scope)) {
      c[k]! -= 1;
      push({ kind: k, jokers: 1 }, c, J - 1);
      c[k]! += 1;
    }
  }
  if (J >= 2) push({ kind: null, jokers: 2 }, c, J - 2);
  return dedupe(out);
}

// ---------------------------------------------------------------- siete pares

function pairsReading(c: readonly number[], J: number, quad: SolverRules['sietePares']['quadAsTwoPairs'], scope: SubstScope): PairPart[] | null {
  const pairs: PairPart[] = [];
  let singlesJokers = 0;
  for (let k = 0; k < c.length; k++) {
    const cnt = c[k]!;
    if (cnt === 0) continue;
    if (quad === 'never' && cnt >= 3) return null;
    for (let i = 0; i < Math.floor(cnt / 2); i++) pairs.push({ kind: k, jokers: 0 });
    if (cnt % 2 === 1) {
      if (!canSubstitute(k, scope)) return null;
      pairs.push({ kind: k, jokers: 1 });
      singlesJokers++;
    }
  }
  const rest = J - singlesJokers;
  if (rest < 0 || rest % 2 !== 0) return null;
  for (let i = 0; i < rest / 2; i++) pairs.push({ kind: null, jokers: 2 });
  return pairs.length === 7 ? pairs : null;
}

const SIETE_PARES_BAHAY: Record<ExposedType, 'chow' | 'pung' | null> = {
  chow: 'chow', pung: 'pung', kang: 'pung', secret: 'pung', sagasa: 'pung', beauty: null, news: null,
};

function sieteParesReadings(c: number[], J: number, exposed: readonly ExposedSummary[], rules: SolverRules): Reading[] {
  const sp = rules.sietePares;
  if (!sp.enabled || exposed.length > Math.min(1, sp.maxExposedMelds)) return [];
  const scope = rules.scope;
  const out: Reading[] = [];
  if (exposed.length === 1) {
    const kind = SIETE_PARES_BAHAY[exposed[0]!.type];
    if (!kind || (kind === 'chow' && sp.setType === 'pung')) return [];
    if (sumCounts(c) + J !== 14) return [];
    const pairs = pairsReading(c, J, sp.quadAsTwoPairs, scope);
    return pairs ? [{ shape: 'sietePares', sets: [], pairs, exposed: [...exposed] }] : [];
  }
  if (sumCounts(c) + J !== 17) return [];
  const tryBahay = (part: SetPart, jUsed: number) => {
    const pairs = pairsReading(c, J - jUsed, sp.quadAsTwoPairs, scope);
    if (pairs) out.push({ shape: 'sietePares', sets: [part], pairs, exposed: [] });
  };
  for (let k = 0; k < c.length; k++) {
    for (let use = Math.min(c[k]!, 3); use >= 1; use--) {
      const need = 3 - use;
      if (need > J || (need > 0 && !canSubstitute(k, scope))) continue;
      c[k]! -= use;
      tryBahay({ type: 'pung', kinds: [k, k, k], jokers: [0, 1, 2].map((i) => i >= use) }, need);
      c[k]! += use;
    }
    if (sp.setType === 'any' && isSuited(k) && k % 9 <= 6) {
      // every natural/joker mix of k, k+1, k+2 with at least one natural
      for (let mask = 0; mask < 7; mask++) {
        const jokerSlots = [0, 1, 2].map((i) => ((mask >> i) & 1) === 1);
        const naturals = [0, 1, 2].filter((i) => !jokerSlots[i]).map((i) => k + i);
        const need = 3 - naturals.length;
        if (need > J || naturals.some((p) => c[p]! < 1)) continue;
        naturals.forEach((p) => c[p]!--);
        tryBahay({ type: 'chow', kinds: [k, k + 1, k + 2], jokers: jokerSlots }, need);
        naturals.forEach((p) => c[p]!++);
      }
    }
  }
  if (J >= 3) tryBahay({ type: 'pung', kinds: [null, null, null], jokers: [true, true, true] }, 3);
  return dedupe(out);
}

// ---------------------------------------------------------------- public API

function readingKey(r: Reading): string {
  const setKey = r.sets.map((s) => `${s.type}:${s.kinds.join(',')}:${s.jokers.map(Number).join('')}`).sort().join(';');
  const pairKey = r.pairs.map((p) => `${p.kind}:${p.jokers}`).sort().join(';');
  return `${r.shape}|${setKey}|${pairKey}`;
}

function dedupe(rs: Reading[]): Reading[] {
  const seen = new Set<string>();
  return rs.filter((r) => {
    const k = readingKey(r);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function naturalized(input: HandInput): { counts: number[]; jokers: number } {
  if (input.jokers > 0 && input.jokerKind === undefined) throw new Error('jokerKind is required to treat jokers as naturals');
  const kinds = [...input.naturals, ...Array.from({ length: input.jokers }, () => input.jokerKind!)];
  return { counts: toCounts(kinds), jokers: 0 };
}

/** True when the hand is complete in at least one legal shape. */
export function isWinningHand(input: HandInput, rules: SolverRules): boolean {
  const n = BAHAY_PER_HAND - input.exposed.length;
  if (canCompleteStandard(toCounts(input.naturals), input.jokers, n, rules.scope)) return true;
  return sieteParesFor(input, rules).length > 0;
}

function sieteParesFor(input: HandInput, rules: SolverRules): Reading[] {
  if (!rules.sietePares.enabled) return [];
  if (input.jokers > 0 && !rules.jokersInSietePares) {
    const nat = naturalized(input);
    return sieteParesReadings(nat.counts, 0, input.exposed, rules);
  }
  return sieteParesReadings(toCounts(input.naturals), input.jokers, input.exposed, rules);
}

/** Every distinct way the hand can be read as a win (for scoring and display). */
export function winningReadings(input: HandInput, rules: SolverRules): Reading[] {
  return [...standardReadings(toCounts(input.naturals), input.jokers, input.exposed, rules.scope), ...sieteParesFor(input, rules)];
}

/** Kinds that would complete a hand one tile short of winning (as a natural tile). */
export function waitingKinds(input: HandInput, rules: SolverRules, candidates: readonly Kind[]): Kind[] {
  return candidates.filter((k) => isWinningHand({ ...input, naturals: [...input.naturals, k] }, rules));
}

export function clearSolverCache(): void {
  memo.clear();
}
