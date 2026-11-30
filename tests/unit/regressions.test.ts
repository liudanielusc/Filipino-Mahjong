// Regressions found by the large simulations (QA Phase 3). Each replays the exact seeded game.
import { describe, expect, it } from 'vitest';
import { seatsToAct } from '../../src/engine/hand';
import { applyMatchAction, createMatch, type MatchState } from '../../src/engine/match';
import { createRng } from '../../src/engine/rng';
import { getPreset } from '../../src/rules/presets';
import { heuristicChoice } from '../helpers/bots';
import { checkMatchInvariants } from '../helpers/invariants';

describe('QA-22: a self-draw win after laying the drawn tile in a beauty set', () => {
  it('scores the win instead of crashing (Visayan, bots game 7694)', () => {
    const rules = getPreset('visayan')!;
    const rng = createRng('large-bots-visayan-7694');
    let m: MatchState = createMatch(rules, 'large-visayan-7694');
    let checked = false;
    for (let step = 0; m.phase !== 'matchOver' && step < 50_000; step++) {
      if (m.phase === 'handOver') {
        m = applyMatchAction(m, { type: 'nextHand' }).match;
        continue;
      }
      const seat = seatsToAct(m.hand, m.rules)[0]!;
      const action = heuristicChoice(m.hand, m.rules, seat, rng);
      const p = m.hand.players[seat]!;
      const drawnInMeld = m.hand.drawnTile !== null && p.melds.some((x) => x.tiles.includes(m.hand.drawnTile!));
      m = applyMatchAction(m, action).match; // threw "Seat 2 has no legal reading to score" before the fix
      checkMatchInvariants(m);
      if (action.type === 'selfDrawWin' && drawnInMeld) {
        const last = m.history.at(-1)!;
        expect(last.result.kind).toBe('win');
        expect(last.scores[0]!.handValue).toBeGreaterThan(0);
        expect(m.balances.reduce((a, b) => a + b, 0)).toBe(0);
        checked = true;
      }
    }
    expect(checked).toBe(true);
    expect(m.phase).toBe('matchOver');
  });
});
