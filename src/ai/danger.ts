// Discard danger from public information only (docs/ARCHITECTURE.md §7).
// Filipino rules have no furiten, so a player may win on a tile they discarded earlier; their own
// discards are only *less likely* to be waited on, never safe.

import { type Kind, isSuited } from '../rules/catalog';
import type { Seat } from '../engine/seating';
import type { AiCtx } from './features';

/** 0..1: how likely opponent `seat` is ready to win, from melds and how long the hand has run. */
export function opponentThreat(ctx: AiCtx, seat: Seat): number {
  const p = ctx.view.players[seat]!;
  const turns = ctx.view.tableDiscards / 4;
  const melds = p.melds.length;
  let t = Math.max(0, (turns - 5) / 12) + melds * 0.13;
  if (ctx.view.wallDrawable < 20) t += 0.15;
  if (ctx.jokerKind !== undefined) t += 0.05; // jokers make every hand closer to ready
  return Math.min(0.95, t);
}

/** 0..1 danger of discarding `kind` against one opponent. */
export function dangerAgainst(ctx: AiCtx, seat: Seat, kind: Kind): number {
  const opp = ctx.view.players[seat]!;
  const discarded = opp.discards.map((t) => ctx.tiles.kindOf[t]!);
  let d = 1;
  if (discarded.includes(kind)) d *= 0.35;
  if (isSuited(kind)) {
    const rank = kind % 9;
    if (rank === 0 || rank === 8) d *= 0.65;
    else if (rank === 1 || rank === 7) d *= 0.85;
    // "suji": a discarded tile three away makes a two-sided wait on this tile less likely
    const sameSuit = (k: number) => Math.floor(k / 9) === Math.floor(kind / 9);
    const suji = [kind - 3, kind + 3].filter((k) => k >= 0 && k < 27 && sameSuit(k) && discarded.includes(k));
    if (suji.length) d *= 0.7;
    // a sequence wait needs neighbours; if they are mostly gone, less danger
    const neighbours = [kind - 2, kind - 1, kind + 1, kind + 2].filter((k) => k >= 0 && k < 27 && sameSuit(k));
    const liveNeighbours = neighbours.reduce((n, k) => n + ctx.unseen[k]!, 0);
    if (liveNeighbours <= 3) d *= 0.75;
  }
  // the fewer copies left unseen, the fewer ways to be waiting on it
  const unseen = ctx.unseen[kind]!;
  if (unseen === 0) d *= 0.35;
  else if (unseen === 1) d *= 0.7;
  return d;
}

/** Danger of discarding `kind`, weighted by each opponent's threat. Returns 0..1. */
export function discardDanger(ctx: AiCtx, kind: Kind): number {
  let total = 0;
  for (let d = 1; d <= 3; d++) {
    const seat = ((ctx.view.seat + d) % 4) as Seat;
    total = Math.max(total, opponentThreat(ctx, seat) * dangerAgainst(ctx, seat, kind));
  }
  return total;
}

export function maxThreat(ctx: AiCtx): number {
  let t = 0;
  for (let d = 1; d <= 3; d++) t = Math.max(t, opponentThreat(ctx, ((ctx.view.seat + d) % 4) as Seat));
  return t;
}
