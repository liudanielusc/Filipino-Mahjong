// Count-vector helpers shared by the solvers. Index = tile kind (0..33 playable range).

import { type Kind, isSuited } from '../rules/catalog';

export const PLAYABLE_SLOTS = 34; // suited 0..26 + honors 27..33 (honors only matter in Visayan)

export function toCounts(kinds: readonly Kind[]): number[] {
  const c = new Array<number>(PLAYABLE_SLOTS).fill(0);
  for (const k of kinds) {
    if (k < 0 || k >= PLAYABLE_SLOTS) throw new RangeError(`Kind ${k} cannot be in a playing hand`);
    c[k]!++;
  }
  return c;
}

export const sumCounts = (c: readonly number[]): number => c.reduce((a, b) => a + b, 0);

/** Can a joker stand for this kind under the ruleset's substitution scope? */
export type SubstScope = 'suited' | 'playable';
export const canSubstitute = (kind: Kind, scope: SubstScope): boolean => (scope === 'suited' ? isSuited(kind) : kind < PLAYABLE_SLOTS);

/** Suited kinds k, k+1, k+2 in one suit. */
export function chowStartsWith(kind: Kind): boolean {
  return isSuited(kind) && kind % 9 <= 6;
}
