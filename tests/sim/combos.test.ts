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
// Reproduce one failure exactly (same ruleset, players and seed):
//   COMBO_REPLAY=combo-20-1 COMBO_GAMES=5 npx vitest run tests/sim/combos.test.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Difficulty, aiAction } from '../../src/ai';
import { type Action, seatsToAct } from '../../src/engine/hand';
import { applyMatchAction, createMatch, type MatchState } from '../../src/engine/match';
import { createRng, type Rng } from '../../src/engine/rng';
import type { Seat } from '../../src/engine/seating';
import { PRESETS } from '../../src/rules/presets';
import type { RulesConfig } from '../../src/rules/schema';
import { LONG_GAME_WARNING, validateRules } from '../../src/rules/validate';
import { FIELDS } from '../../src/ui/setup/fields';
import { heuristicChoice } from '../helpers/bots';
import { checkMatchInvariants } from '../helpers/invariants';
import { crossCheckWins, legalWinCount } from '../helpers/crossCheck';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const CONFIGS = Number(env.COMBO_CONFIGS ?? 8);
const GAMES = Number(env.COMBO_GAMES ?? 2);
const LARGE = env.COMBO_CONFIGS !== undefined;
const REPLAY = env.COMBO_REPLAY;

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

interface Planned {
  cfg: number;
  g: number;
  seed: string;
  rules: RulesConfig;
  players: Player[];
}

/** The deterministic run plan: the same configs, players and seeds every time. */
function* schedule(configs: number, games: number, stats: { rejectedConfigs: number }): Generator<Planned> {
  const rng = createRng('combos');
  for (let cfg = 0; cfg < configs; ) {
    const rules = randomRules(rng);
    if (!rules) {
      stats.rejectedConfigs++;
      continue;
    }
    for (let g = 0; g < games; g++) {
      const players = [0, 1, 2, 3].map(() => PLAYERS[rng.int(PLAYERS.length)]!);
      yield { cfg, g, seed: `combo-${cfg}-${g}`, rules, players };
    }
    cfg++;
  }
}

describe('rule combinations with win cross-check', () => {
  it(`${CONFIGS} random rulesets × ${GAMES} games`, () => {
    const out = {
      configs: 0, rejectedConfigs: 0, games: 0, completed: 0, hands: 0, wins: 0, multiWinHands: 0, draws: 0, actions: 0,
      winsCrossChecked: 0, methods: {} as Record<string, number>, failures: [] as string[], wallClockS: 0,
      // games stopped at the step limit under a ruleset the setup screen warns can run very long (QA-27)
      longGamesWarned: [] as string[],
    };
    const t0 = performance.now();
    let replayed: { error: string; rules: RulesConfig; players: Player[]; match: MatchState } | null = null;
    let lastCfg = -1;
    const replayCfg = REPLAY ? Number(REPLAY.split('-')[1]) + 1 : CONFIGS;
    for (const { cfg, seed, rules, players } of schedule(replayCfg, GAMES, out)) {
      if (cfg !== lastCfg) {
        out.configs++;
        lastCfg = cfg;
      }
      if (REPLAY && seed !== REPLAY) continue;
      out.games++;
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
        // Excused only when all of these hold, so a real loop, stall or progression bug still fails:
        // the setup screen warned about this ruleset, every one of 100+ hands ended properly (invariants
        // were checked on every action), and at least 90% of them were draws, the documented cause.
        const warned = validateRules(rules).warnings.includes(LONG_GAME_WARNING);
        const draws = m.history.filter((h) => h.result.kind === 'draw').length;
        if ((e as Error).message === 'step limit' && warned && m.phase === 'playing' && m.history.length > 100 && draws >= 0.9 * m.history.length) {
          out.longGamesWarned.push(`${seed}: ${m.history.length} hands, ${draws} draws`);
          out.games--; // not a completed game, and not a failure: the player was warned and can quit at any time
          continue;
        }
        if (REPLAY) {
          replayed = { error: (e as Error).message, rules, players, match: m };
        }
        if (out.failures.length < 100) out.failures.push(`${seed} [${rules.id} ${JSON.stringify(players)}]: ${(e as Error).message}`);
      }
    }
    out.wallClockS = Math.round((performance.now() - t0) / 1000);
    if (REPLAY && replayed) {
      mkdirSync('qa-artifacts', { recursive: true });
      writeFileSync(`qa-artifacts/replay-${REPLAY}.json`, JSON.stringify(replayed, null, 1));
    }
    if (LARGE && !REPLAY) {
      mkdirSync('qa-artifacts', { recursive: true });
      writeFileSync('qa-artifacts/sim-combos.json', JSON.stringify(out, null, 2));
    }
    console.log(JSON.stringify(out));
    expect(out.failures).toEqual([]);
    expect(out.completed).toBe(out.games);
  }, 3_600_000);
});
