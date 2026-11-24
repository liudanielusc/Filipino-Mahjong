// Low-level helpers that turn hand state into solver input. Kept free of any scoring import so the
// scoring engine can use them without an import cycle.

import type { Kind } from '../../rules/catalog';
import type { RulesConfig } from '../../rules/schema';
import { buildTileSet, type TileId, type TileSet } from '../../rules/tileset';
import type { ExposedSummary, HandInput, SolverRules } from '../../solver/solver';
import type { Seat } from '../seating';
import type { HandState, Meld } from './types';

export interface Ctx {
  rules: RulesConfig;
  tiles: TileSet;
  solver: SolverRules;
}

const ctxCache = new WeakMap<RulesConfig, Ctx>();

export function ctxFor(rules: RulesConfig): Ctx {
  let ctx = ctxCache.get(rules);
  if (!ctx) {
    ctx = {
      rules,
      tiles: buildTileSet(rules),
      solver: { scope: rules.joker.substitutes, sietePares: rules.sietePares, jokersInSietePares: rules.joker.allowInSietePares },
    };
    ctxCache.set(rules, ctx);
  }
  return ctx;
}

export const kindOf = (ctx: Ctx, id: TileId): Kind => ctx.tiles.kindOf[id]!;
export const isJokerTile = (s: Pick<HandState, 'jokerIds'>, id: TileId): boolean => s.jokerIds.includes(id);

export function exposedSummaries(ctx: Ctx, melds: readonly Meld[]): ExposedSummary[] {
  return melds.map((m) => ({ type: m.type, kinds: m.tiles.map((t) => kindOf(ctx, t)) }));
}

export type WinContext = 'self' | 'discard';

/** Jokers are wild except in a discard win when allowInDiscardWin is off (then they are naturals). */
export function solverInput(
  s: Pick<HandState, 'jokerIds' | 'joker'>,
  ctx: Ctx,
  concealed: readonly TileId[],
  melds: readonly Meld[],
  context: WinContext,
): HandInput {
  const wild = context === 'self' || ctx.rules.joker.allowInDiscardWin;
  const naturals: Kind[] = [];
  let jokers = 0;
  for (const t of concealed) {
    if (wild && isJokerTile(s, t)) jokers++;
    else naturals.push(kindOf(ctx, t));
  }
  const input: HandInput = { naturals, jokers, exposed: exposedSummaries(ctx, melds) };
  if (s.joker.kind !== undefined) input.jokerKind = s.joker.kind;
  return input;
}

/** Solver input for a seat plus an optional extra tile (a discard being claimed). */
export function handInput(s: HandState, ctx: Ctx, seat: Seat, extra: TileId | null, context: WinContext): HandInput {
  const p = s.players[seat]!;
  return solverInput(s, ctx, extra === null ? p.concealed : [...p.concealed, extra], p.melds, context);
}
