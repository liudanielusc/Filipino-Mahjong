// Minimum-hand check used by the engine before offering a win (scoring.minHandValue > 0).

import type { RulesConfig } from '../rules/schema';
import type { TileId } from '../rules/tileset';
import type { HandState, WinMethod } from '../engine/hand/types';
import type { Seat } from '../engine/seating';
import { buildFacts } from './facts';
import { type WinScore, evaluateWin } from './evaluate';

export function meetsMinimum(s: HandState, rules: RulesConfig, seat: Seat, extra: TileId | null, method: WinMethod, from?: Seat): boolean {
  const own = s.players[seat]!.concealed;
  const concealed = extra === null ? own : [...own, extra];
  const winningTile = extra ?? s.drawnTile ?? own[own.length - 1]!;
  const facts = buildFacts(s, rules, seat, concealed, winningTile, method, from);
  if (facts.readings.length === 0) return false;
  const best = evaluateWin(facts, rules);
  return handOwnValue(best, rules) >= rules.scoring.minHandValue;
}

/**
 * What the hand itself is worth for the minimum: ambitions and flowers, capped, plus flat amounts, but not
 * the máno bonus. The máno bonus is a payment adjustment for the seat, not a quality of the hand; counting it let a
 * máno with a growing streak bonus clear any minimum while nobody else could, so the deal never passed and
 * the match never ended (QA-25).
 */
export function handOwnValue(sc: Pick<WinScore, 'ambitions' | 'flowerBonus' | 'flatValue'>, rules: RulesConfig): number {
  const raw = sc.ambitions.filter((h) => !h.flat).reduce((n, h) => n + h.value, 0) + sc.flowerBonus;
  const capped = rules.scoring.cap !== null ? Math.min(raw, rules.scoring.cap) : raw;
  return capped + sc.flatValue;
}
