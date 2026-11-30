// Independent oracles for the rules engine (QA Phase 1).
//
// 1. A brute-force win checker written separately from src/solver (no memo, no joker arithmetic:
//    jokers are expanded by trying every substitution) is compared with the solver on random hands.
// 2. Scoring fixtures whose expected values were worked out by hand from docs/RULES.md §8.1 (Classic
//    Family, quarter-units) and §8.2 (Big Ambitions), not by running the scorer.
// 3. Payment conservation properties.

import { describe, expect, it } from 'vitest';
import { apply, legalActions, type WinMethod } from '../../src/engine/hand';
import { createRng, shuffleInPlace } from '../../src/engine/rng';
import type { Seat } from '../../src/engine/seating';
import { customizeRules } from '../../src/rules/merge';
import { CLASSIC_NO_JOKER, PINOY_STANDARD } from '../../src/rules/presets';
import { BIG_AMBITIONS } from '../../src/rules/scoringTables';
import type { RulesConfig } from '../../src/rules/schema';
import { buildFacts } from '../../src/scoring/facts';
import { evaluateWin } from '../../src/scoring/evaluate';
import { winPayments } from '../../src/scoring/payments';
import { settleHand } from '../../src/scoring/settle';
import { type SolverRules, isWinningHand } from '../../src/solver/solver';
import { type HandScript, buildHand, tileIn } from '../helpers/handBuilder';

// ------------------------------------------------------------------ 1. brute-force win oracle

/** Naive: can these counts form n sets + (pair if needPair)? Suited only, no jokers. */
function naive(counts: number[], n: number, needPair: boolean): boolean {
  const i = counts.findIndex((c) => c > 0);
  if (i < 0) return n === 0 && !needPair;
  if (counts[i]! >= 3 && n > 0) {
    counts[i]! -= 3;
    const ok = naive(counts, n - 1, needPair);
    counts[i]! += 3;
    if (ok) return true;
  }
  if (i < 27 && i % 9 <= 6 && counts[i + 1]! > 0 && counts[i + 2]! > 0 && n > 0) {
    counts[i]!--; counts[i + 1]!--; counts[i + 2]!--;
    const ok = naive(counts, n - 1, needPair);
    counts[i]!++; counts[i + 1]!++; counts[i + 2]!++;
    if (ok) return true;
  }
  if (counts[i]! >= 2 && needPair) {
    counts[i]! -= 2;
    const ok = naive(counts, n, false);
    counts[i]! += 2;
    if (ok) return true;
  }
  return false;
}

/** Brute force with jokers: try every suited kind for every joker. */
function bruteForceWin(kinds: number[], jokers: number): boolean {
  const counts = new Array(34).fill(0);
  kinds.forEach((k) => counts[k]++);
  const rec = (j: number): boolean => {
    if (j === 0) return naive([...counts], 5, true);
    for (let k = 0; k < 27; k++) {
      counts[k]++;
      const ok = rec(j - 1);
      counts[k]--;
      if (ok) return true;
    }
    return false;
  };
  return rec(jokers);
}

const STANDARD_ONLY: SolverRules = {
  scope: 'suited',
  sietePares: { enabled: false, setType: 'any', quadAsTwoPairs: 'concealedUndeclared', maxExposedMelds: 1 },
  jokersInSietePares: true,
};

function randomCompleteKinds(rng: ReturnType<typeof createRng>): number[] {
  for (;;) {
    const counts = new Array(27).fill(0);
    const out: number[] = [];
    let ok = true;
    for (let s = 0; s < 5 && ok; s++) {
      if (rng.next() < 0.45) {
        const k = rng.int(27);
        if (counts[k] > 1) ok = false;
        else for (let i = 0; i < 3; i++) { counts[k]++; out.push(k); }
      } else {
        const st = rng.int(3) * 9 + rng.int(7);
        if ([st, st + 1, st + 2].some((k) => counts[k] > 3)) ok = false;
        else [st, st + 1, st + 2].forEach((k) => { counts[k]++; out.push(k); });
      }
    }
    const e = rng.int(27);
    if (!ok || counts[e] > 2) continue;
    out.push(e, e);
    return out;
  }
}

describe('solver vs independent brute-force oracle', () => {
  it('agrees on 3,000 random near-complete hands with 0–2 jokers', () => {
    const rng = createRng('oracle-win');
    let wins = 0;
    for (let i = 0; i < 3000; i++) {
      const complete = shuffleInPlace(randomCompleteKinds(rng), rng);
      const jokers = rng.int(3);
      const hand = complete.slice(jokers); // jokers replace some tiles
      // perturb half the time: swap one tile for a random one
      if (rng.next() < 0.5 && hand.length) hand[rng.int(hand.length)] = rng.int(27);
      if (hand.some((k) => hand.filter((x) => x === k).length > 4)) continue;
      const expected = bruteForceWin(hand, jokers);
      const got = isWinningHand({ naturals: hand, jokers, exposed: [] }, STANDARD_ONLY);
      expect(got, `${hand.join(',')} +${jokers}J`).toBe(expected);
      if (expected) wins++;
    }
    expect(wins).toBeGreaterThan(500); // the sample really contains both outcomes
  });

  it('agrees on 2,000 fully random 17-tile hands (almost all non-winning)', () => {
    const rng = createRng('oracle-random');
    const deck = Array.from({ length: 108 }, (_, i) => i % 27);
    for (let i = 0; i < 2000; i++) {
      const hand = shuffleInPlace([...deck], rng).slice(0, 17);
      expect(isWinningHand({ naturals: hand, jokers: 0, exposed: [] }, STANDARD_ONLY)).toBe(bruteForceWin(hand, 0));
    }
  });
});

// ------------------------------------------------------------------ 2. hand-computed scoring fixtures

function score(script: HandScript, seat: Seat, code: string, method: WinMethod, from?: Seat) {
  const s = buildHand(script);
  const selfDraw = method === 'selfDraw' || method === 'bisaklat';
  const tile = tileIn(s, script.rules, selfDraw ? seat : from!, code);
  const own = s.players[seat]!.concealed;
  const sc = evaluateWin(buildFacts(s, script.rules, seat, selfDraw ? own : [...own, tile], tile, method, from), script.rules);
  return { sc, ids: sc.ambitions.map((a) => a.id).sort(), payments: winPayments(sc, script.rules).map((p) => [p.from, p.amount]) };
}
const h = (winner: Seat, hand: string, from?: Seat, tile?: string): [string, string, string, string] => {
  const out: [string, string, string, string] = ['', '', '', ''];
  out[winner] = hand;
  if (from !== undefined) out[from] = tile!;
  return out;
};
const R = CLASSIC_NO_JOKER;
const BIG = customizeRules(CLASSIC_NO_JOKER, { scoring: { table: BIG_AMBITIONS } });

interface Fixture {
  name: string;
  script: HandScript;
  seat: Seat;
  tile: string;
  method: WinMethod;
  from?: Seat;
  ambitions: string[];
  handValue: number; // q, computed by hand
  payments: [number, number][];
}

// Every fixture gives the winner a flower (so "sin flores" does not apply) unless stated, and the
// default 8 table discards (no quick win).
const FIXTURES: Fixture[] = [
  {
    name: 'escalera + all chow + all up + single (Classic): 4+2+1+1+1 = 9',
    script: { rules: R, hands: h(1, '123m 456m 789m 123p 456p 7s', 0, '7s'), flowers: { 1: '1z' } },
    seat: 1, tile: '7s', method: 'discard', from: 0,
    ambitions: ['allChow', 'allUp', 'base', 'escalera', 'single'], handValue: 9, payments: [[0, 18], [2, 9], [3, 9]],
  },
  {
    name: 'siete pares + all up (Classic): 4+2+1 = 7, no wait bonus on siete pares',
    script: { rules: R, hands: h(1, '11m 33m 55m 77m 99m 22p 44p 66s', 0, '6s'), flowers: { 1: '1z' } },
    seat: 1, tile: '6s', method: 'discard', from: 0,
    ambitions: ['allUp', 'base', 'sietePares'], handValue: 7, payments: [[0, 14], [2, 7], [3, 7]],
  },
  {
    name: 'full flush + all pung + all up + back to back (Classic): 4+2+1+1+1 = 9',
    script: { rules: R, hands: h(1, '111m 222m 444m 666m 88m 99m', 0, '9m'), flowers: { 1: '1z' } },
    seat: 1, tile: '9m', method: 'discard', from: 0,
    ambitions: ['allPung', 'allUp', 'backToBack', 'base', 'fullFlush'], handValue: 9, payments: [[0, 18], [2, 9], [3, 9]],
  },
  {
    name: 'paníngit with an exposed pung (Classic): 4+1 = 5',
    script: { rules: R, hands: h(1, '13m 456m 789s 123s 55p', 0, '2m'), melds: { 1: [{ type: 'pung', tiles: '777p', claimedFrom: 2 }] }, flowers: { 1: '1z' } },
    seat: 1, tile: '2m', method: 'discard', from: 0,
    ambitions: ['base', 'paningit'], handValue: 5, payments: [[0, 10], [2, 5], [3, 5]],
  },
  {
    name: 'joker búnot (Pinoy Standard): escalera + all chow + all up = 4+2+1+1 = 8, each pays 2H = 16',
    script: { rules: PINOY_STANDARD, hands: h(1, '123m 456m 789m 123p 4p 6p 77s 5s'), jokerKind: '5s', turn: 1, flowers: { 1: '1z' } },
    seat: 1, tile: '5s', method: 'selfDraw',
    ambitions: ['allChow', 'allUp', 'base', 'escalera'], handValue: 8, payments: [[0, 16], [2, 16], [3, 16]],
  },
  {
    name: 'sin flores at the win (Classic): plain all-pung hand with no flowers: 4+1+1+1+1 = 8',
    script: { rules: R, hands: h(1, '111m 222p 333s 444m 55p 66s', 0, '6s') },
    seat: 1, tile: '6s', method: 'discard', from: 0,
    ambitions: ['allPung', 'allUp', 'backToBack', 'base', 'noFlowersAtWin'], handValue: 8, payments: [[0, 16], [2, 8], [3, 8]],
  },
  {
    name: 'Big Ambitions all pung + all up + back to back: 4+4+1+1 = 10',
    script: { rules: BIG, hands: h(1, '111m 222p 333s 444m 55p 66s', 0, '6s'), flowers: { 1: '1z' } },
    seat: 1, tile: '6s', method: 'discard', from: 0,
    ambitions: ['allPung', 'allUp', 'backToBack', 'base'], handValue: 10, payments: [[0, 20], [2, 10], [3, 10]],
  },
  {
    name: 'quick win on the 4th table discard (Classic): 4+1+1+1+4 = 11',
    script: { rules: R, hands: h(1, '123m 456m 789p 123s 456s 9s', 0, '9s'), flowers: { 1: '1z' }, tableDiscards: 4 },
    seat: 1, tile: '9s', method: 'discard', from: 0,
    ambitions: ['allChow', 'allUp', 'base', 'quickWin', 'single'], handValue: 11, payments: [[0, 22], [2, 11], [3, 11]],
  },
];

describe('scoring fixtures computed by hand', () => {
  for (const f of FIXTURES) {
    it(f.name, () => {
      const r = score(f.script, f.seat, f.tile, f.method, f.from);
      expect(r.ids).toEqual([...f.ambitions].sort());
      expect(r.sc.handValue).toBe(f.handValue);
      expect(r.payments).toEqual(f.payments);
    });
  }

  it('two winners on one discard (multipleWin "all") are each settled as a tódas', () => {
    const rules = customizeRules(R, { claims: { multipleWin: 'all' } });
    let s = buildHand({
      rules,
      hands: ['5p 11s 55s 99m 88m 44m 123p 789p', '22m 33m 66m 77m 22s 33s 44s 66s', '123p 789p 234s 678s 567m 5p', '123m 456m 789m 123s 46p 99s'],
      flowers: { 2: '1z', 3: '2z' },
    });
    s = apply(s, rules, { type: 'discard', seat: 0, tile: tileIn(s, rules, 0, '5p') }).state;
    s = apply(s, rules, { type: 'claimWin', seat: 2 }).state;
    s = apply(s, rules, { type: 'claimWin', seat: 3 }).state;
    const { scores, payments } = settleHand(s, rules);
    // seat 2: all chow + all up + single = 4+1+1+1 = 7; seat 3: escalera + all chow + all up + paníngit = 4+2+1+1+1 = 9
    expect(scores.map((x) => [x.facts.seat, x.handValue])).toEqual([[2, 7], [3, 9]]);
    const paidBy = (from: number) => payments.filter((p) => p.from === from).reduce((n, p) => n + p.amount, 0);
    expect(paidBy(0)).toBe(14 + 18);
    expect(paidBy(1)).toBe(7 + 9);
  });

  it('a drawn hand settles nothing; instant payouts already made stand', () => {
    let s = buildHand({ rules: R, hands: ['1m 111p', '', '', ''], filler: 0 });
    s.ledger.push({ from: 1, to: 0, amount: 1, reason: 'kang' });
    s = apply(s, R, { type: 'discard', seat: 0, tile: tileIn(s, R, 0, '1m') }).state;
    expect(s.result).toEqual({ kind: 'draw', reason: 'wallExhausted' });
    expect(settleHand(s, R)).toEqual({ scores: [], payments: [] });
    expect(s.ledger).toEqual([{ from: 1, to: 0, amount: 1, reason: 'kang' }]);
  });
});

// ------------------------------------------------------------------ 3. properties

describe('payment properties', () => {
  it('tódas pays 4H in total (2H + H + H) and búnot 6H, with no flats, bonuses or doubles', () => {
    const rng = createRng('pay-prop');
    let checked = 0;
    for (let i = 0; i < 300; i++) {
      const kinds = randomCompleteKinds(rng);
      const codes = kinds.map((k) => `${(k % 9) + 1}${'mps'[Math.floor(k / 9)]}`);
      const last = codes.pop()!;
      const hand = codes.join(' ');
      for (const method of ['discard', 'selfDraw'] as const) {
        const script: HandScript =
          method === 'discard'
            ? { rules: R, hands: h(1, hand, 0, last), flowers: { 1: '1z' } }
            : { rules: R, hands: h(1, `${hand} ${last}`), turn: 1, flowers: { 1: '1z' } };
        const r = score(script, 1, last, method, method === 'discard' ? 0 : undefined);
        const total = r.payments.reduce((n, p) => n + p[1]!, 0);
        expect(total).toBe(r.sc.handValue * (method === 'discard' ? 4 : 6));
        checked++;
      }
    }
    expect(checked).toBe(600);
  });

  it('every legal win offered by the engine scores at least the base', () => {
    const s = buildHand({ rules: R, hands: ['123m 456m 789m 123p 456p 77s', '', '', ''] });
    expect(legalActions(s, R, 0).some((a) => a.type === 'selfDrawWin')).toBe(true);
    const own = s.players[0]!.concealed;
    const sc = evaluateWin(buildFacts(s, R, 0, own, own.at(-1)!, 'selfDraw'), R);
    expect(sc.handValue).toBeGreaterThanOrEqual(R.scoring.table.ambitions.base.value);
  });
});

export type { RulesConfig };
