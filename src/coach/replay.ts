// Any hand of a match, played again from the match's own seed and action log. Nothing extra is saved for this: the
// log already decides every tile. Used by the coach's review, and open to anything else that wants to look back.

import type { Action } from '../engine/hand';
import { type MatchState, applyMatchAction, createMatch } from '../engine/match';

/**
 * Calls `visit` before every move of hand `index` (0 is the first), with the table as it stood.
 * False when the log does not lead to the result the match shows, e.g. a scripted position.
 */
export function replayHand(match: MatchState, index: number, visit: (before: MatchState, action: Action) => void): boolean {
  const want = match.history[index];
  if (!want) return false;
  try {
    let m = createMatch(match.rules, match.seed);
    for (const action of match.actionLog) {
      if (m.history.length > index) break;
      if (m.history.length === index && action.type !== 'nextHand') visit(m, action);
      m = { ...applyMatchAction(m, action).match, actionLog: [] }; // the log is not needed, and copying it at every move is slow
    }
    const got = m.history[index];
    return got !== undefined && JSON.stringify(got.result) === JSON.stringify(want.result);
  } catch {
    return false;
  }
}
