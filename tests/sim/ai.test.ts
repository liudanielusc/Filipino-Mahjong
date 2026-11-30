// AI strength and robustness simulations.
//   AI_HANDS=4000 npx vitest run tests/sim/ai.test.ts       (strength)
//   AI_FUZZ_HANDS=10000 npx vitest run tests/sim/ai.test.ts  (no illegal moves, invariants)
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/ai';
import { applyMatchAction, createMatch, type MatchState } from '../../src/engine/match';
import { createRng } from '../../src/engine/rng';
import { customizeRules } from '../../src/rules/merge';
import { CLASSIC_NO_JOKER, PINOY_STANDARD, VISAYAN } from '../../src/rules/presets';
import type { RulesConfig } from '../../src/rules/schema';
import { type Levels, playHandAI } from '../helpers/aiPlay';
import { checkMatchInvariants } from '../helpers/invariants';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const HANDS = Number(env.AI_HANDS ?? 240);
const FUZZ_HANDS = Number(env.AI_FUZZ_HANDS ?? 120);
const long = (r: RulesConfig) => customizeRules(r, { match: { length: 'hands', hands: 100_000 } });

interface Tally {
  hands: number;
  q: Record<Difficulty, number>;
  seatsPlayed: Record<Difficulty, number>;
  wins: Record<Difficulty, number>;
  dealIns: Record<Difficulty, number>;
}

/** One `strong` player against three `weak` ones, rotating the strong seat every hand. */
function headToHead(rules: RulesConfig, strong: Difficulty, weak: Difficulty, hands: number, seed: string): Tally {
  const t: Tally = { hands: 0, q: { easy: 0, medium: 0, hard: 0 }, seatsPlayed: { easy: 0, medium: 0, hard: 0 }, wins: { easy: 0, medium: 0, hard: 0 }, dealIns: { easy: 0, medium: 0, hard: 0 } };
  let m: MatchState = createMatch(long(rules), seed);
  const rng = createRng(`${seed}-ai`);
  for (let h = 0; h < hands; h++) {
    const levels = [weak, weak, weak, weak] as Levels;
    levels[h % 4] = strong;
    const before = [...m.balances];
    m = playHandAI(m, levels, rng);
    const last = m.history.at(-1)!;
    levels.forEach((lvl, seat) => {
      t.q[lvl] += m.balances[seat]! - before[seat]!;
      t.seatsPlayed[lvl]++;
    });
    if (last.result.kind === 'win') {
      for (const w of last.result.wins) {
        t.wins[levels[w.seat]!]++;
        if (w.from !== undefined) t.dealIns[levels[w.from]!]++;
      }
    }
    m = applyMatchAction(m, { type: 'nextHand' }).match;
    t.hands++;
  }
  return t;
}

const perSeat = (t: Tally, lvl: Difficulty) => t.q[lvl] / Math.max(1, t.seatsPlayed[lvl]);

describe('AI strength', () => {
  it.each([
    ['pinoyStandard', PINOY_STANDARD],
    ['classicNoJoker', CLASSIC_NO_JOKER],
    ['visayan', VISAYAN],
  ] as const)('%s: Hard beats Easy and Medium beats Easy', (_id, rules) => {
    const hardVsEasy = headToHead(rules, 'hard', 'easy', HANDS, `hve-${_id}`);
    const medVsEasy = headToHead(rules, 'medium', 'easy', HANDS, `mve-${_id}`);
    const report = (t: Tally, s: Difficulty, w: Difficulty) =>
      `${s} ${perSeat(t, s).toFixed(2)} q/hand vs ${w} ${perSeat(t, w).toFixed(2)}; win share ${s} ${((t.wins[s] / t.hands) * 100).toFixed(1)}%; deal-ins ${s} ${((t.dealIns[s] / t.seatsPlayed[s]) * 100).toFixed(1)}% vs ${w} ${((t.dealIns[w] / t.seatsPlayed[w]) * 100).toFixed(1)}%`;
    console.log(`[ai] ${_id} (${HANDS} hands) hard-vs-easy: ${report(hardVsEasy, 'hard', 'easy')}`);
    console.log(`[ai] ${_id} (${HANDS} hands) medium-vs-easy: ${report(medVsEasy, 'medium', 'easy')}`);
    const hardVsMed = headToHead(rules, 'hard', 'medium', HANDS, `hvm-${_id}`);
    console.log(`[ai] ${_id} (${HANDS} hands) hard-vs-medium: ${report(hardVsMed, 'hard', 'medium')}`);
    if (env.AI_HANDS) {
      const row = (t: Tally, s: Difficulty, w: Difficulty) => ({
        strongQPerHand: +perSeat(t, s).toFixed(3), weakQPerHand: +perSeat(t, w).toFixed(3),
        strongWinShare: +(t.wins[s] / t.hands).toFixed(3), strongDealInRate: +(t.dealIns[s] / t.seatsPlayed[s]).toFixed(3),
        weakDealInRate: +(t.dealIns[w] / t.seatsPlayed[w]).toFixed(3),
      });
      mkdirSync('qa-artifacts', { recursive: true });
      writeFileSync(`qa-artifacts/ai-strength-${_id}.json`, JSON.stringify({
        hands: HANDS, hardVsEasy: row(hardVsEasy, 'hard', 'easy'), mediumVsEasy: row(medVsEasy, 'medium', 'easy'), hardVsMedium: row(hardVsMed, 'hard', 'medium'),
      }, null, 2));
    }
    expect(perSeat(hardVsEasy, 'hard')).toBeGreaterThan(perSeat(hardVsEasy, 'easy'));
    expect(hardVsEasy.wins.hard / hardVsEasy.hands).toBeGreaterThan(0.25); // more than a fair quarter
    expect(perSeat(medVsEasy, 'medium')).toBeGreaterThan(perSeat(medVsEasy, 'easy'));
    // with enough hands to be meaningful, each level must beat the one below it (QA-11)
    if (HANDS >= 1500) expect(perSeat(hardVsMed, 'hard')).toBeGreaterThan(perSeat(hardVsMed, 'medium'));
  }, 3_600_000);
});

describe('AI fuzz', () => {
  it.each([
    ['pinoyStandard', PINOY_STANDARD],
    ['classicNoJoker', CLASSIC_NO_JOKER],
    ['visayan', VISAYAN],
  ] as const)('%s: mixed-level AI never makes an illegal move and every invariant holds', (_id, rules) => {
    let m = createMatch(long(rules), `aifuzz-${_id}`);
    const rng = createRng(`aifuzz-${_id}-ai`);
    const all: Difficulty[] = ['easy', 'medium', 'hard'];
    const per = Math.ceil(FUZZ_HANDS / 3);
    let wins = 0;
    for (let h = 0; h < per; h++) {
      const levels = [0, 1, 2, 3].map((i) => all[(h + i) % 3]!) as Levels;
      m = playHandAI(m, levels, rng, checkMatchInvariants);
      if (m.history.at(-1)!.result.kind === 'win') wins++;
      m = applyMatchAction(m, { type: 'nextHand' }).match;
    }
    console.log(`[ai-fuzz] ${_id}: ${per} hands, ${wins} wins`);
    expect(wins).toBeGreaterThan(0);
  }, 1_200_000);
});
