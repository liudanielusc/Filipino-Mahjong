// Test bots for fuzzing and simulations. These are NOT the game AI (Phase 5): they only pick among
// legalActions() with a simple tile-connectivity heuristic, so games reach real wins as well as
// draws. They read the hand state directly, which is fine for engine tests.

import { type Action, type HandState, legalActions, seatsToAct } from '../../src/engine/hand';
import { applyMatchAction, type MatchState } from '../../src/engine/match';
import type { Rng } from '../../src/engine/rng';
import type { Seat } from '../../src/engine/seating';
import { isSuited } from '../../src/rules/catalog';
import type { RulesConfig } from '../../src/rules/schema';
import { buildTileSet } from '../../src/rules/tileset';

export function heuristicChoice(s: HandState, rules: RulesConfig, seat: Seat, rng: Rng): Action {
  const legal = legalActions(s, rules, seat);
  if (legal.length === 0) throw new Error(`seat ${seat} has no legal action`);
  const win = legal.find((a) => a.type === 'selfDrawWin' || a.type === 'claimWin');
  if (win) return win;
  const pick = (type: Action['type'], p: number) => (rng.next() < p ? legal.find((a) => a.type === type) : undefined);
  const declared = pick('secret', 1) ?? pick('sagasa', 1) ?? pick('beauty', 1) ?? pick('news', 1);
  if (declared) return declared;
  if (s.step === 'claims') return pick('kang', 1) ?? pick('pung', 0.6) ?? pick('chow', 0.4) ?? legal.find((a) => a.type === 'pass')!;

  const tiles = buildTileSet(rules);
  const hand = s.players[seat]!.concealed.filter((t) => !s.jokerIds.includes(t)).map((t) => tiles.kindOf[t]!);
  const score = (k: number) => {
    let v = 0;
    for (const h of hand) {
      if (h === k) v += 3;
      else if (isSuited(k) && isSuited(h) && Math.floor(h / 9) === Math.floor(k / 9)) {
        const d = Math.abs(h - k);
        if (d === 1) v += 2;
        else if (d === 2) v += 1;
      }
    }
    return v + rng.next() * 0.5;
  };
  const discards = legal.filter((a): a is Extract<Action, { type: 'discard' }> => a.type === 'discard');
  const nonJoker = discards.filter((a) => !s.jokerIds.includes(a.tile));
  const pool = nonJoker.length ? nonJoker : discards;
  return pool.reduce((best, a) => (score(tiles.kindOf[a.tile]!) < score(tiles.kindOf[best.tile]!) ? a : best));
}

/** Play the current hand of a match to its end with bots. `onStep` runs after every action. */
export function playHand(m: MatchState, rng: Rng, onStep?: (m: MatchState) => void, maxSteps = 2000): MatchState {
  let steps = 0;
  while (m.phase === 'playing') {
    const seats = seatsToAct(m.hand, m.rules);
    if (seats.length === 0) throw new Error('Deadlock: no seat can act');
    const seat = seats[0]!;
    m = applyMatchAction(m, heuristicChoice(m.hand, m.rules, seat, rng)).match;
    onStep?.(m);
    if (++steps > maxSteps) throw new Error('Hand did not end');
  }
  return m;
}

export function playMatch(m: MatchState, rng: Rng, onStep?: (m: MatchState) => void, maxHands = 200): MatchState {
  let hands = 0;
  while (m.phase !== 'matchOver') {
    m = playHand(m, rng, onStep);
    m = applyMatchAction(m, { type: 'nextHand' }).match;
    onStep?.(m);
    if (++hands > maxHands) throw new Error('Match did not end');
  }
  return m;
}
