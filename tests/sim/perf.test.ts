// AI decision time per level and ruleset, from real game positions. Fails only if a level is far too slow
// for a phone (desktop numbers × ~4 should stay within a frame budget of ~250 ms at p99).
//   AI_PERF_STEPS=6000 npx vitest run tests/sim/perf.test.ts   (writes qa-artifacts/ai-latency.json)
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Difficulty, aiAction } from '../../src/ai';
import { seatsToAct } from '../../src/engine/hand';
import { applyMatchAction, createMatch } from '../../src/engine/match';
import { createRng } from '../../src/engine/rng';
import { customizeRules } from '../../src/rules/merge';
import { CLASSIC_NO_JOKER, PINOY_STANDARD, VISAYAN } from '../../src/rules/presets';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const STEPS = Number(env.AI_PERF_STEPS ?? 1500);
const LEVELS = ['easy', 'medium', 'hard'] as const;

describe('AI performance', () => {
  it('decides quickly at every level on every ruleset', () => {
    const report: Record<string, Record<Difficulty, { n: number; p50: number; p95: number; p99: number; max: number }>> = {};
    for (const base of [PINOY_STANDARD, CLASSIC_NO_JOKER, VISAYAN]) {
      const rules = customizeRules(base, { match: { length: 'hands', hands: 1000 } });
      const times: Record<Difficulty, number[]> = { easy: [], medium: [], hard: [] };
      let m = createMatch(rules, `perf-${base.id}`);
      const rng = createRng(`perf-ai-${base.id}`);
      for (let step = 0; step < STEPS; step++) {
        if (m.phase === 'handOver') {
          m = applyMatchAction(m, { type: 'nextHand' }).match;
          continue;
        }
        const seat = seatsToAct(m.hand, m.rules)[0]!;
        let chosen = null;
        for (const level of LEVELS) {
          const t0 = performance.now();
          const a = aiAction(m.hand, m.rules, seat, level, rng);
          times[level].push(performance.now() - t0);
          if (level === 'hard') chosen = a;
        }
        m = applyMatchAction(m, chosen!).match;
      }
      const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) * p)]!;
      const r2 = (x: number) => Math.round(x * 100) / 100;
      report[base.id] = Object.fromEntries(
        LEVELS.map((l) => [l, { n: times[l].length, p50: r2(pct(times[l], 0.5)), p95: r2(pct(times[l], 0.95)), p99: r2(pct(times[l], 0.99)), max: r2(Math.max(...times[l])) }]),
      ) as Record<Difficulty, { n: number; p50: number; p95: number; p99: number; max: number }>;
      for (const l of LEVELS) {
        expect(pct(times[l], 0.95)).toBeLessThan(60);
        expect(pct(times[l], 0.99)).toBeLessThan(60);
      }
    }
    if (env.AI_PERF_STEPS) {
      mkdirSync('qa-artifacts', { recursive: true });
      writeFileSync('qa-artifacts/ai-latency.json', JSON.stringify(report, null, 2));
    }
  }, 600_000);
});
