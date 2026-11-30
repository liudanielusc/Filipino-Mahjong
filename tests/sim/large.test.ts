// Large-scale seeded simulations (QA Phase 3). Skipped unless LARGE_SIM is set:
//   LARGE_SIM=ai   SIM_VARIANT=pinoyStandard SIM_GAMES=1000  npx vitest run tests/sim/large.test.ts
//   LARGE_SIM=bots SIM_VARIANT=visayan       SIM_GAMES=10000 npx vitest run tests/sim/large.test.ts
// Each game is a full match (the preset's default length). Every action is checked by the same
// invariants as the fuzz tests. Results are written to qa-artifacts/sim-<mode>-<variant>.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Difficulty, aiAction } from '../../src/ai';
import { seatsToAct } from '../../src/engine/hand';
import { applyMatchAction, createMatch, type MatchState } from '../../src/engine/match';
import { createRng } from '../../src/engine/rng';
import { getPreset } from '../../src/rules/presets';
import { heuristicChoice } from '../helpers/bots';
import { checkMatchInvariants } from '../helpers/invariants';
import { crossCheckWins, legalWinCount } from '../helpers/crossCheck';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const MODE = env.LARGE_SIM as 'ai' | 'bots' | undefined;
const VARIANT = env.SIM_VARIANT ?? 'pinoyStandard';
const GAMES = Number(env.SIM_GAMES ?? 100);
// SIM_CROSSCHECK=1: before every action, play out every offered win on a copy and require it to settle
const CROSS = env.SIM_CROSSCHECK === '1';
const LEVELS: Difficulty[] = ['easy', 'medium', 'hard'];

describe.skipIf(!MODE)('large simulation', () => {
  it(`${MODE} × ${GAMES} games of ${VARIANT}`, () => {
    const rules = getPreset(VARIANT);
    if (!rules) throw new Error(`unknown variant ${VARIANT}`);
    const r = {
      mode: MODE, variant: VARIANT, games: GAMES, completed: 0, engineErrors: [] as string[], invariantViolations: [] as string[],
      deadlocks: 0, illegalAiActions: 0, hands: 0, wins: 0, draws: 0, actions: 0, turnsPerHand: 0,
      winsBySeat: [0, 0, 0, 0], winsByLevel: { easy: 0, medium: 0, hard: 0 } as Record<Difficulty, number>,
      seatsByLevel: { easy: 0, medium: 0, hard: 0 } as Record<Difficulty, number>,
      methods: {} as Record<string, number>, maxHandValue: 0, latencyMs: { p50: 0, p95: 0, p99: 0, max: 0 }, wallClockS: 0,
      // decisions over 100 ms, to replay and tell a slow position from GC or CPU contention
      winsCrossChecked: 0,
      slowDecisions: [] as { game: number; step: number; level: Difficulty; ms: number }[],
    };
    const latencies: number[] = [];
    const t0 = performance.now();
    for (let g = 0; g < GAMES; g++) {
      const levels = [0, 1, 2, 3].map((i) => LEVELS[(g + i) % 3]!) as Difficulty[];
      const rng = createRng(`large-${MODE}-${VARIANT}-${g}`);
      let m: MatchState = createMatch(rules, `large-${VARIANT}-${g}`);
      let steps = 0;
      try {
        while (m.phase !== 'matchOver') {
          if (++steps > 50_000) {
            r.deadlocks++;
            throw new Error('step limit');
          }
          if (m.phase === 'handOver') {
            const last = m.history.at(-1)!;
            r.hands++;
            if (last.result.kind === 'draw') r.draws++;
            else {
              r.wins++;
              for (const w of last.result.wins) {
                r.winsBySeat[w.seat]!++;
                r.winsByLevel[levels[w.seat]!]++;
                r.methods[w.method] = (r.methods[w.method] ?? 0) + 1;
              }
              for (const s of last.scores) r.maxHandValue = Math.max(r.maxHandValue, s.handValue);
            }
            levels.forEach((l) => r.seatsByLevel[l]++);
            m = applyMatchAction(m, { type: 'nextHand' }).match;
            continue;
          }
          const seats = seatsToAct(m.hand, m.rules);
          if (seats.length === 0) {
            r.deadlocks++;
            throw new Error('no seat can act');
          }
          if (CROSS) {
            const problems = crossCheckWins(m);
            r.winsCrossChecked += legalWinCount(m);
            if (problems.length) throw new Error(`cross-check: ${problems.join('; ')}`);
          }
          const seat = seats[0]!;
          let action;
          if (MODE === 'ai') {
            const t = performance.now();
            action = aiAction(m.hand, m.rules, seat, levels[seat]!, rng);
            const ms = performance.now() - t;
            latencies.push(ms);
            if (ms > 100 && r.slowDecisions.length < 50) r.slowDecisions.push({ game: g, step: steps, level: levels[seat]!, ms: Math.round(ms) });
          } else {
            action = heuristicChoice(m.hand, m.rules, seat, rng);
          }
          try {
            m = applyMatchAction(m, action).match;
          } catch (e) {
            r.illegalAiActions++;
            throw e;
          }
          r.actions++;
          try {
            checkMatchInvariants(m);
          } catch (e) {
            r.invariantViolations.push(`game ${g}: ${(e as Error).message}`);
            throw e;
          }
        }
        r.completed++;
      } catch (e) {
        if (r.engineErrors.length < 20) r.engineErrors.push(`game ${g}: ${(e as Error).message}`);
      }
    }
    r.wallClockS = Math.round((performance.now() - t0) / 1000);
    r.turnsPerHand = r.hands ? Math.round(r.actions / r.hands) : 0;
    if (latencies.length) {
      latencies.sort((a, b) => a - b);
      const q = (p: number) => Number(latencies[Math.floor((latencies.length - 1) * p)]!.toFixed(2));
      r.latencyMs = { p50: q(0.5), p95: q(0.95), p99: q(0.99), max: Number(latencies.at(-1)!.toFixed(1)) };
    }
    mkdirSync('qa-artifacts', { recursive: true });
    writeFileSync(`qa-artifacts/sim-${MODE}-${VARIANT}${CROSS ? '-crosscheck' : ''}.json`, JSON.stringify(r, null, 2));
    console.log(JSON.stringify(r));
    expect(r.completed).toBe(GAMES);
    expect(r.invariantViolations).toEqual([]);
    expect(r.deadlocks).toBe(0);
  }, 24 * 3600_000);
});
