// WinFacts: everything the scorer needs about one win, gathered from the hand state. Built either
// after the hand ended (settlement) or before a win is taken (minimum-hand check).

import type { Kind } from '../rules/catalog';
import type { RulesConfig } from '../rules/schema';
import type { TileId } from '../rules/tileset';
import { type Reading, winningReadings } from '../solver/solver';
import { ctxFor, kindOf, solverInput } from '../engine/hand/input';
import type { HandState, Meld, WinMethod, WinRecord } from '../engine/hand/types';
import type { Seat } from '../engine/seating';

export interface WinFacts {
  seat: Seat;
  method: WinMethod;
  from?: Seat;
  winningTile: TileId;
  winningKind: Kind;
  winningTileIsJoker: boolean;
  /** The winner's concealed tiles including the winning tile. */
  concealed: TileId[];
  melds: Meld[];
  flowers: number;
  everHadFlower: boolean;
  jokersEnabled: boolean;
  jokersHeld: number;
  dealer: Seat;
  dealerStreak: number;
  tableDiscards: number;
  doubles: boolean;
  /** Face-up copies of the winning kind elsewhere on the table (not counting the winning tile). */
  visibleOfWinningKind: number;
  readings: Reading[];
}

function faceUpCount(s: HandState, rules: RulesConfig, kind: Kind, except: TileId): number {
  const ctx = ctxFor(rules);
  const ids: TileId[] = [];
  for (const p of s.players) {
    ids.push(...p.discards);
    for (const m of p.melds) if (m.type !== 'secret') ids.push(...m.tiles);
  }
  if (s.joker.indicator !== undefined) ids.push(s.joker.indicator);
  return ids.filter((t) => t !== except && kindOf(ctx, t) === kind).length;
}

/** Facts for a win, given the winner's full concealed tiles (winning tile included). */
export function buildFacts(
  s: HandState,
  rules: RulesConfig,
  seat: Seat,
  concealed: readonly TileId[],
  winningTile: TileId,
  method: WinMethod,
  from?: Seat,
): WinFacts {
  const ctx = ctxFor(rules);
  const p = s.players[seat]!;
  const context = method === 'selfDraw' || method === 'bisaklat' ? 'self' : 'discard';
  const readings = winningReadings(solverInput(s, ctx, concealed, p.melds, context), ctx.solver);
  const facts: WinFacts = {
    seat,
    method,
    winningTile,
    winningKind: kindOf(ctx, winningTile),
    winningTileIsJoker: s.jokerIds.includes(winningTile),
    concealed: [...concealed],
    melds: structuredClone(p.melds),
    flowers: p.flowers.length,
    everHadFlower: p.everHadFlower,
    jokersEnabled: s.joker.kind !== undefined,
    jokersHeld: concealed.filter((t) => s.jokerIds.includes(t)).length,
    dealer: s.dealer,
    dealerStreak: s.dealerStreak,
    tableDiscards: s.tableDiscards,
    doubles: s.doubles,
    visibleOfWinningKind: faceUpCount(s, rules, kindOf(ctx, winningTile), winningTile),
    readings,
  };
  if (from !== undefined) facts.from = from;
  return facts;
}

/** Facts for a recorded win in an ended hand. */
export function factsFromWin(s: HandState, rules: RulesConfig, win: WinRecord): WinFacts {
  const p = s.players[win.seat]!;
  // The winning tile is added only when this winner does not hold it: a co-winner on the same discard.
  // A drawn tile already laid down in a set (e.g. a Visayan beauty declared before a self-draw win) is
  // held in a meld and must not be counted twice (QA-22).
  const held = p.concealed.includes(win.winningTile) || p.melds.some((m) => m.tiles.includes(win.winningTile));
  return buildFacts(s, rules, win.seat, held ? p.concealed : [...p.concealed, win.winningTile], win.winningTile, win.method, win.from);
}
