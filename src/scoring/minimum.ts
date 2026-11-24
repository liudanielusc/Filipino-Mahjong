// Minimum-hand check used by the engine before offering a win (scoring.minHandValue > 0).

import type { RulesConfig } from '../rules/schema';
import type { TileId } from '../rules/tileset';
import type { HandState, WinMethod } from '../engine/hand/types';
import type { Seat } from '../engine/seating';
import { buildFacts } from './facts';
import { evaluateWin } from './evaluate';

export function meetsMinimum(s: HandState, rules: RulesConfig, seat: Seat, extra: TileId | null, method: WinMethod, from?: Seat): boolean {
  const own = s.players[seat]!.concealed;
  const concealed = extra === null ? own : [...own, extra];
  const winningTile = extra ?? s.drawnTile ?? own[own.length - 1]!;
  const facts = buildFacts(s, rules, seat, concealed, winningTile, method, from);
  if (facts.readings.length === 0) return false;
  const best = evaluateWin(facts, rules);
  return best.handValue + best.flatValue >= rules.scoring.minHandValue;
}
