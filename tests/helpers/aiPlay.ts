// Drive matches with the real AI (Phase 5). Every AI action goes through applyMatchAction, which
// rejects anything not in legalActions, so an illegal AI move fails the run.

import { type Difficulty, aiAction } from '../../src/ai';
import { seatsToAct } from '../../src/engine/hand';
import { applyMatchAction, type MatchState } from '../../src/engine/match';
import type { Rng } from '../../src/engine/rng';

export type Levels = [Difficulty, Difficulty, Difficulty, Difficulty];

export function playHandAI(m: MatchState, levels: Levels, rng: Rng, onStep?: (m: MatchState) => void, maxSteps = 2000): MatchState {
  let steps = 0;
  while (m.phase === 'playing') {
    const seats = seatsToAct(m.hand, m.rules);
    if (seats.length === 0) throw new Error('Deadlock: no seat can act');
    const seat = seats[0]!;
    m = applyMatchAction(m, aiAction(m.hand, m.rules, seat, levels[seat]!, rng)).match;
    onStep?.(m);
    if (++steps > maxSteps) throw new Error('Hand did not end');
  }
  return m;
}
