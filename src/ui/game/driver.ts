// Pure session stepping, shared by the React hook and the tests. The AI's random-number state is
// carried in the session, so a resumed game makes exactly the moves it would have made.

import { aiAction } from '../../ai';
import { type Action, seatsToAct } from '../../engine/hand';
import { applyMatchAction } from '../../engine/match';
import { rngFromState } from '../../engine/rng';
import type { Seat } from '../../engine/seating';
import type { GameSession } from '../../persistence/session';

export const HUMAN: Seat = 0;

/** The AI seat that must move next, or null when the game waits for the human (or is between hands). */
export function nextAiSeat(s: GameSession): Seat | null {
  if (s.match.phase !== 'playing') return null;
  return seatsToAct(s.match.hand, s.match.rules).find((seat) => seat !== HUMAN) ?? null;
}

export function applyAi(s: GameSession, seat: Seat): GameSession {
  const rng = rngFromState(s.aiRng);
  const action = aiAction(s.match.hand, s.match.rules, seat, s.levels[seat]!, rng);
  return { ...s, match: applyMatchAction(s.match, action).match, aiRng: rng.state() };
}

export function applyHuman(s: GameSession, action: Action): GameSession {
  if (action.seat !== HUMAN) throw new Error('Only the human seat acts through applyHuman');
  return { ...s, match: applyMatchAction(s.match, action).match };
}

export function nextHand(s: GameSession): GameSession {
  return s.match.phase === 'handOver' ? { ...s, match: applyMatchAction(s.match, { type: 'nextHand' }).match } : s;
}
