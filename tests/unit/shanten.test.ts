import { describe, expect, it } from 'vitest';
import { parseKinds } from '../../src/engine/notation';
import { createRng, shuffleInPlace } from '../../src/engine/rng';
import { toCounts } from '../../src/solver/counts';
import { sieteParesShanten, standardShanten } from '../../src/solver/shanten';
import { type SolverRules, isWinningHand, waitingKinds } from '../../src/solver/solver';

const sh = (n: string, j = 0, exposed = 0) => standardShanten(toCounts(parseKinds(n)), j, exposed);
const SP = { enabled: true, setType: 'any' as const, quadAsTwoPairs: 'concealedUndeclared' as const };
const sp = (n: string, j = 0) => sieteParesShanten(toCounts(parseKinds(n)), j, [], SP);

describe('standard shanten (5 báhay + eye)', () => {
  it('scores complete, ready and near hands', () => {
    expect(sh('123m 456m 789m 123p 456p 77s')).toBe(-1);
    expect(sh('123m 456m 789m 123p 456p 7s')).toBe(0); // single wait
    expect(sh('123m 456m 789m 123p 45p 77s')).toBe(0); // two-sided
    expect(sh('123m 456m 789m 123p 47p 77s')).toBe(1);
    expect(sh('147m 258p 369s 159m 26p 4s')).toBeGreaterThanOrEqual(3); // scattered: far from ready
  });

  it('counts exposed sets and jokers', () => {
    expect(sh('789m 123p 456p 77s', 0, 2)).toBe(-1);
    expect(sh('789m 123p 456p 7s', 0, 2)).toBe(0);
    expect(sh('123m 456m 789m 123p 47p 77s', 1)).toBe(0);
    expect(sh('123m 456m 789m 123p 47p 77s', 3)).toBe(-1);
  });
});

describe('siete pares shanten', () => {
  it('reaches −1 on a complete hand and 0 when ready', () => {
    expect(sp('11m 33m 55m 77m 99m 22p 44p 678s')).toBe(-1);
    expect(sp('11m 33m 55m 77m 99m 22p 44p 67s')).toBe(0);
    expect(sp('11m 33m 55m 77m 99m 22p 4p 678s')).toBe(0);
    expect(sp('11m 33m 55m 77m 99m 22p 4p 678s', 1)).toBe(-1);
  });
});

// Random hands near completion, cross-checked against the exact solver.
function randomComplete(rng: ReturnType<typeof createRng>): number[] {
  for (;;) {
    const counts = new Array(34).fill(0);
    const kinds: number[] = [];
    const add = (k: number) => {
      counts[k]++;
      kinds.push(k);
    };
    let ok = true;
    for (let i = 0; i < 5 && ok; i++) {
      if (rng.next() < 0.5) {
        const k = rng.int(27);
        if (counts[k] > 1) ok = false;
        else [0, 1, 2].forEach(() => add(k));
      } else {
        const s = rng.int(3) * 9 + rng.int(7);
        if ([s, s + 1, s + 2].some((k) => counts[k] > 3)) ok = false;
        else [s, s + 1, s + 2].forEach(add);
      }
    }
    const e = rng.int(27);
    if (!ok || counts[e] > 2) continue;
    add(e);
    add(e);
    return kinds;
  }
}

describe('shanten agrees with the exact solver', () => {
  const rules: SolverRules = { scope: 'suited', sietePares: { ...SP, enabled: false, maxExposedMelds: 1 }, jokersInSietePares: true };
  const suited = Array.from({ length: 27 }, (_, i) => i);

  it('−1 exactly when the solver says complete; 0 exactly when the solver finds a wait', () => {
    const rng = createRng('shanten-cross');
    for (let i = 0; i < 400; i++) {
      const complete = randomComplete(rng);
      expect(standardShanten(toCounts(complete), 0, 0)).toBe(-1);
      // swap one tile for a random one: complete or not, both views must agree
      const changed = shuffleInPlace([...complete], rng).slice(1);
      const extra = rng.int(27);
      const hand = [...changed, extra];
      if (hand.filter((k) => k === extra).length > 4) continue;
      const win = isWinningHand({ naturals: hand, jokers: 0, exposed: [] }, rules);
      expect(standardShanten(toCounts(hand), 0, 0) === -1).toBe(win);
      // a 16-tile hand: ready iff some tile completes it
      const sixteen = hand.slice(1);
      const ready = waitingKinds({ naturals: sixteen, jokers: 0, exposed: [] }, rules, suited).length > 0;
      expect(standardShanten(toCounts(sixteen), 0, 0) === 0).toBe(ready);
    }
  });

  it('jokers: −1 matches the solver with 1–3 jokers', () => {
    const rng = createRng('shanten-jokers');
    for (let i = 0; i < 300; i++) {
      const complete = randomComplete(rng);
      const j = 1 + rng.int(3);
      const naturals = shuffleInPlace([...complete], rng).slice(j);
      const extra = rng.int(2) ? [rng.int(27)] : [];
      const hand = [...naturals.slice(extra.length), ...extra];
      const win = isWinningHand({ naturals: hand, jokers: j, exposed: [] }, rules);
      expect(standardShanten(toCounts(hand), j, 0) === -1).toBe(win);
    }
  });
});
