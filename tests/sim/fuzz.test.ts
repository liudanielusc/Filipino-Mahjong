// Fuzz: many seeded hands played by the test bots under several rulesets, checking every
// invariant after every action. Default size keeps `npm test` quick; the Phase 3 exit run uses
//   FUZZ_HANDS=10000 npx vitest run tests/sim
import { describe, expect, it } from 'vitest';
import { applyMatchAction, createMatch } from '../../src/engine/match';
import { createRng } from '../../src/engine/rng';
import { customizeRules } from '../../src/rules/merge';
import { CLASSIC_NO_JOKER, PINOY_STANDARD, VISAYAN } from '../../src/rules/presets';
import type { RulesConfig } from '../../src/rules/schema';
import { BIG_AMBITIONS, DOLLAR_TABLE } from '../../src/rules/scoringTables';
import { validateRules } from '../../src/rules/validate';
import { playHand } from '../helpers/bots';
import { checkMatchInvariants } from '../helpers/invariants';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const HANDS = Number(env.FUZZ_HANDS ?? 300);

const HOUSE_MIX = customizeRules(PINOY_STANDARD, {
  joker: { liveCopies: 4, allowInClaims: true, discard: 'allowedDead', revealTiming: 'beforeFlowers' },
  kang: { addFromDiscard: true, claimedPaidBy: 'discarder' },
  claims: { multipleWin: 'all' },
  scoring: { doublesRule: true },
  match: { length: 'hands', hands: 1000 },
}, { id: 'houseMix', name: 'House mix' });

const BIG_MIN = customizeRules(PINOY_STANDARD, {
  scoring: { table: BIG_AMBITIONS, minHandValue: 6 },
  dealer: { bonus: 1, streakBonus: 1 },
  jaiAlai: { sidePot: true, markersPerAmbition: 1 },
  match: { length: 'hands', hands: 1000 },
}, { id: 'bigAmbitionsMin', name: 'Big ambitions with a minimum' });

const DOLLAR_CAP = customizeRules(CLASSIC_NO_JOKER, {
  scoring: { table: DOLLAR_TABLE, cap: 40, doublesRule: true, perFlower: 1 },
  match: { length: 'hands', hands: 1000 },
}, { id: 'dollarCap', name: 'Dollar table with a cap' });

const RULESETS: RulesConfig[] = [
  BIG_MIN,
  DOLLAR_CAP,
  customizeRules(PINOY_STANDARD, { match: { length: 'hands', hands: 1000 } }),
  customizeRules(CLASSIC_NO_JOKER, { match: { length: 'hands', hands: 1000 } }),
  customizeRules(VISAYAN, { match: { length: 'hands', hands: 1000 } }),
  HOUSE_MIX,
];

describe('fuzz', () => {
  it.each(RULESETS.map((r) => [r.id, r] as const))('%s: invariants hold over seeded hands', (_id, rules) => {
    expect(validateRules(rules).errors).toEqual([]);
    const stats = { hands: 0, wins: 0, draws: 0, methods: {} as Record<string, number>, kangs: 0, robs: 0, jokerWins: 0 };
    const perRuleset = Math.ceil(HANDS / RULESETS.length);
    let m = createMatch(rules, `fuzz-${rules.id}`);
    const rng = createRng(`fuzz-bots-${rules.id}`);
    while (stats.hands < perRuleset) {
      m = playHand(m, rng, checkMatchInvariants);
      const r = m.hand.result!;
      stats.hands++;
      if (r.kind === 'draw') stats.draws++;
      else {
        stats.wins++;
        for (const w of r.wins) {
          stats.methods[w.method] = (stats.methods[w.method] ?? 0) + 1;
          if (w.readings.some((rd) => rd.sets.some((x) => x.jokers.some(Boolean)) || rd.pairs.some((p) => p.jokers > 0))) stats.jokerWins++;
          expect(w.readings.length).toBeGreaterThan(0);
        }
      }
      stats.kangs += m.hand.players.reduce((n, p) => n + p.melds.filter((x) => ['kang', 'secret', 'sagasa'].includes(x.type)).length, 0);
      if (r.kind === 'win' && r.wins.some((w) => w.method === 'robbedSagasa')) stats.robs++;
      m = applyMatchAction(m, { type: 'nextHand' }).match;
      checkMatchInvariants(m);
      if (m.phase === 'matchOver') m = createMatch(rules, `fuzz-${rules.id}-${stats.hands}`);
    }
    console.log(`[fuzz] ${rules.id}: ${JSON.stringify(stats)}`);
    expect(stats.wins).toBeGreaterThan(0);
  }, 600_000);
});
