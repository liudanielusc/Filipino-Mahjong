// The memoized suffix search in solver/shanten.ts must give exactly the same shanten as the
// original exhaustive search, kept here verbatim as the reference (QA performance fix).
import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/engine/rng';
import { PLAYABLE_SLOTS } from '../../src/solver/counts';
import { standardShanten } from '../../src/solver/shanten';

interface Block {
  m: number;
  t: number;
  p: number;
}

/** All Pareto-useful (m, t, p) for one suit's 9 counts (or the 7 honors, which cannot chow). */
function refSuitBlocks(counts: number[], honors: boolean): Block[] {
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
  return kept;
}


function referenceShanten(counts: readonly number[], jokers: number, exposedSets: number): number {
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
  for (const part of parts) merge(refSuitBlocks(part, false));
  if (honors.some((x) => x > 0)) merge(refSuitBlocks(honors, true));

  let best = Infinity;
  for (const { m, t, p } of combos) {
    const M = m + exposedSets;
    if (M > 5) continue;
    const T = Math.min(t, 5 - M);
    best = Math.min(best, 2 * (5 - M) - T - p);
  }
  return Math.max(-1, best - jokers);
}

describe('shanten: memoized search equals the reference search', () => {
  it('agrees on 20,000 random hands, including one-suit-heavy hands', () => {
    const rng = createRng('shanten-equivalence');
    for (let n = 0; n < 20_000; n++) {
      const counts = new Array<number>(PLAYABLE_SLOTS).fill(0);
      const exposed = rng.int(3);
      const jokers = rng.int(3);
      const size = 17 - 3 * exposed - jokers - rng.int(2);
      // a third of the hands pile into one suit, the worst case for the old search
      const heavySuit = n % 3 === 0 ? rng.int(3) : -1;
      for (let placed = 0; placed < size; ) {
        const k = heavySuit >= 0 && rng.next() < 0.8 ? heavySuit * 9 + rng.int(9) : rng.int(PLAYABLE_SLOTS);
        if (counts[k]! < 4) {
          counts[k]!++;
          placed++;
        }
      }
      expect(standardShanten(counts, jokers, exposed)).toBe(referenceShanten(counts, jokers, exposed));
    }
  });

  it('is fast on the worst case: 14 tiles in one suit', () => {
    const counts = new Array<number>(PLAYABLE_SLOTS).fill(0);
    [2, 2, 2, 1, 2, 1, 2, 1, 1].forEach((c, i) => (counts[i] = c));
    const t = performance.now();
    standardShanten(counts, 0, 1);
    expect(performance.now() - t).toBeLessThan(50);
  });
});
