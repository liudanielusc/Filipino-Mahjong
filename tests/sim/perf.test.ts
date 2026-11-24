// AI decision time per level, from real game positions. Prints percentiles; fails only if a level
// is far too slow for a phone (desktop numbers × ~4 should stay under a frame budget of ~250 ms).
import { describe, expect, it } from 'vitest';
import { type Difficulty, aiAction } from '../../src/ai';
import { seatsToAct } from '../../src/engine/hand';
import { applyMatchAction, createMatch } from '../../src/engine/match';
import { createRng } from '../../src/engine/rng';
import { customizeRules } from '../../src/rules/merge';
import { PINOY_STANDARD } from '../../src/rules/presets';

describe('AI performance', () => {
  it('decides quickly at every level', () => {
    const rules = customizeRules(PINOY_STANDARD, { match: { length: 'hands', hands: 1000 } });
    const times: Record<Difficulty, number[]> = { easy: [], medium: [], hard: [] };
    let m = createMatch(rules, 'perf');
    const rng = createRng('perf-ai');
    for (let step = 0; step < 3000; step++) {
      if (m.phase === 'handOver') {
        m = applyMatchAction(m, { type: 'nextHand' }).match;
        continue;
      }
      const seat = seatsToAct(m.hand, m.rules)[0]!;
      let chosen = null;
      for (const level of ['easy', 'medium', 'hard'] as const) {
        const t0 = performance.now();
        const a = aiAction(m.hand, m.rules, seat, level, rng);
        times[level].push(performance.now() - t0);
        if (level === 'hard') chosen = a;
      }
      m = applyMatchAction(m, chosen!).match;
    }
    const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) * p)]!;
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const xs = times[level];
      console.log(`[perf] ${level}: n=${xs.length} median ${pct(xs, 0.5).toFixed(2)} ms, p95 ${pct(xs, 0.95).toFixed(2)} ms, max ${Math.max(...xs).toFixed(1)} ms`);
      expect(pct(xs, 0.95)).toBeLessThan(60);
    }
  }, 300_000);
});
