// Read-only helpers over HandState shared by legal.ts and reducer.ts.

import type { Kind } from '../../rules/catalog';
import type { TileId } from '../../rules/tileset';
import { meetsMinimum } from '../../scoring/minimum';
import { type Reading, isWinningHand, winningReadings } from '../../solver/solver';
import type { Seat } from '../seating';
import { drawableLeft } from '../wall';
import { type Ctx, type WinContext, handInput, isJokerTile, kindOf } from './input';
import type { HandState, PlayerHand, WinMethod } from './types';

export { type Ctx, type WinContext, ctxFor, exposedSummaries, handInput, isJokerTile, kindOf, solverInput } from './input';

export const isFlower = (ctx: Ctx, id: TileId): boolean => ctx.tiles.roleOf[kindOf(ctx, id)] === 'flower';
export const drawable = (s: HandState): number => drawableLeft(s.wall);

/** Hand size counting every meld as 3 (kangs and NEWS took a gift for their 4th tile). */
export const effectiveSize = (p: PlayerHand): number => p.concealed.length + 3 * p.melds.length;

/** Natural concealed tiles that are not jokers, as tile ids. */
export const naturalTiles = (s: HandState, ids: readonly TileId[]): TileId[] => ids.filter((t) => !isJokerTile(s, t));

/**
 * Can `seat` legally win now: by self-draw (extra = null), or on `extra` (a discard or a robbed
 * sagása tile)? The hand must have a real decomposition and, if the table has a minimum, enough value.
 */
export function canWin(s: HandState, ctx: Ctx, seat: Seat, extra: TileId | null, context: WinContext, method?: WinMethod, from?: Seat): boolean {
  if (!isWinningHand(handInput(s, ctx, seat, extra, context), ctx.solver)) return false;
  if (ctx.rules.scoring.minHandValue <= 0) return true;
  const m: WinMethod = method ?? (context === 'self' ? 'selfDraw' : 'discard');
  return meetsMinimum(s, ctx.rules, seat, extra, m, from);
}

export function readingsFor(s: HandState, ctx: Ctx, seat: Seat, context: WinContext): Reading[] {
  return winningReadings(handInput(s, ctx, seat, null, context), ctx.solver);
}

/**
 * Choose concealed tiles for a claim or declaration: naturals of each wanted kind first, then
 * jokers when the rules allow them. Returns null if the tiles are not there.
 */
export function pickTilesForKinds(s: HandState, ctx: Ctx, seat: Seat, kinds: readonly Kind[], allowJokers: boolean): TileId[] | null {
  const pool = [...s.players[seat]!.concealed].sort((a, b) => a - b);
  const used = new Set<TileId>();
  const out: TileId[] = [];
  const missing: number[] = [];
  kinds.forEach((k, i) => {
    const t = pool.find((id) => !used.has(id) && !isJokerTile(s, id) && kindOf(ctx, id) === k);
    if (t === undefined) missing.push(i);
    else {
      used.add(t);
      out[i] = t;
    }
  });
  if (missing.length === 0) return out;
  if (!allowJokers) return null;
  for (const i of missing) {
    const j = pool.find((id) => !used.has(id) && isJokerTile(s, id));
    if (j === undefined) return null;
    used.add(j);
    out[i] = j;
  }
  // at least one natural tile is needed in any claim or declaration
  return out.some((t) => !isJokerTile(s, t)) ? out : null;
}
