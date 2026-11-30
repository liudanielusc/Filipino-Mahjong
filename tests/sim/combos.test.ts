// Rule-combination simulations with a win cross-check (QA engine certification).
//
// Each config starts from a random preset and changes every house-rule control the setup screen
// offers (src/ui/setup/fields.ts) at random; configs the validator rejects are skipped, exactly as
// the setup screen would. Seats are a random mix of test bots and the three AI levels.
//
// After every action, the cross-check takes every win the engine currently offers to any seat and
// plays it out on a copy of the match (other seats pass), then requires that the hand settles:
// "the win validator and the scorer never disagree". QA-22 was exactly such a disagreement.
//
//   COMBO_CONFIGS=400 COMBO_GAMES=5 npx vitest run tests/sim/combos.test.ts
// Default (part of `npm test`): 8 configs × 2 games. Large runs write qa-artifacts/sim-combos.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Difficulty, aiAction } from '../../src/ai';
import { type Action, seatsToAct } from '../../src/engine/hand';
import { applyMatchAction, createMatch, type MatchState } from '../../src/engine/match';
import { createRng, type Rng } from '../../src/engine/rng';
import type { Seat } from '../../src/engine/seating';
import { PRESETS } from '../../src/rules/presets';
import type { RulesConfig } from '../../src/rules/schema';
import { validateRules } from '../../src/rules/validate';
import { FIELDS } from '../../src/ui/setup/fields';
import { heuristicChoice } from '../helpers/bots';
import { checkMatchInvariants } from '../helpers/invariants';
import { crossCheckWins, legalWinCount } from '../helpers/crossCheck';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const CONFIGS = Number(env.COMBO_CONFIGS ?? 8);
const GAMES = Number(env.COMBO_GAMES ?? 2);
const LARGE = env.COMBO_CONFIGS !== undefined;

type Player = 'bot' | Difficulty;
const PLAYERS: Player[] = ['bot', 'easy', 'medium', 'hard'];

/** A random valid ruleset: a preset with every visible control set at random (each with p = 0.5). */
export function randomRules(rng: Rng): RulesConfig | null {
  let r: RulesConfig = structuredClone(PRESETS[rng.int(PRESETS.length)]!) as RulesConfig;
  for (const f of FIELDS) {
    if (f.visible && !f.visible(r)) continue;
    if (rng.next() < 0.5) continue;
    if (f.kind === 'bool') r = f.set(r, rng.next() < 0.5);
    else r = f.set(r, f.options![rng.int(f.options!.length)]!.value);
  }
  // keep runs bounded: very long lengths are covered by the preset simulations
  if (r.match.length === 'full' || r.match.length === 'eastSouth') r = FIELDS.find((f) => f.id === 'match.length')!.set(r, 'east');
  return validateRules(r).errors.length === 0 ? r : null;
}

function choose(m: MatchState, seat: Seat, who: Player, rng: Rng): Action {
  return who === 'bot' ? heuristicChoice(m.hand, m.rules, seat, rng) : aiAction(m.hand, m.rules, seat, who, rng);
}

describe('rule combinations with win cross-check', () => {
  it(`${CONFIGS} random rulesets × ${GAMES} games`, () => {
    const out = {
      configs: 0, rejectedConfigs: 0, games: 0, completed: 0, hands: 0, wins: 0, multiWinHands: 0, draws: 0, actions: 0,
      winsCrossChecked: 0, methods: {} as Record<string, number>, failures: [] as string[], wallClockS: 0,
    };
    const t0 = performance.now();
    const rng = createRng('combos');
    while (out.configs < CONFIGS) {
      const rules = randomRules(rng);
      if (!rules) {
        out.rejectedConfigs++;
        continue;
      }
      const cfg = out.configs++;
      for (let g = 0; g < GAMES; g++) {
        out.games++;
        const seed = `combo-${cfg}-${g}`;
        const players = [0, 1, 2, 3].map(() => PLAYERS[rng.int(PLAYERS.length)]!);
        const prng = createRng(`${seed}-players`);
        let m = createMatch(rules, seed);
        try {
          for (let step = 0; m.phase !== 'matchOver'; step++) {
            if (step > 50_000) throw new Error('step limit');
            if (m.phase === 'handOver') {
              const last = m.history.at(-1)!;
              out.hands++;
              if (last.result.kind === 'draw') out.draws++;
              else {
                out.wins++;
                if (last.result.wins.length > 1) out.multiWinHands++;
                for (const w of last.result.wins) out.methods[w.method] = (out.methods[w.method] ?? 0) + 1;
              }
              m = applyMatchAction(m, { type: 'nextHand' }).match;
              continue;
            }
            const problems = crossCheckWins(m);
            out.winsCrossChecked += legalWinCount(m);
            if (problems.length) throw new Error(`cross-check: ${problems.join('; ')}`);
            const seat = seatsToAct(m.hand, m.rules)[0]!;
            m = applyMatchAction(m, choose(m, seat, players[seat]!, prng)).match;
            out.actions++;
            checkMatchInvariants(m);
          }
          out.completed++;
        } catch (e) {
          if (out.failures.length < 30) out.failures.push(`${seed} [${rules.id} ${JSON.stringify(players)}]: ${(e as Error).message}`);
        }
      }
    }
    out.wallClockS = Math.round((performance.now() - t0) / 1000);
    if (LARGE) {
      mkdirSync('qa-artifacts', { recursive: true });
      writeFileSync('qa-artifacts/sim-combos.json', JSON.stringify(out, null, 2));
    }
    console.log(JSON.stringify(out));
    expect(out.failures).toEqual([]);
    expect(out.completed).toBe(out.games);
  }, 3_600_000);
});
