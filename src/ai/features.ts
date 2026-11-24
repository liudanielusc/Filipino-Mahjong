// Hand features the AI computes from its PlayerView only: counts, shanten, live (unseen) tiles and
// ukeire (how many unseen tiles would improve the hand).

import { type Kind, KINDS } from '../rules/catalog';
import type { RulesConfig } from '../rules/schema';
import { buildTileSet, type TileId, type TileSet } from '../rules/tileset';
import { PLAYABLE_SLOTS } from '../solver/counts';
import { sieteParesShanten, standardShanten } from '../solver/shanten';
import type { Meld } from '../engine/hand/types';
import type { PlayerView } from '../engine/view';

export interface HandShape {
  counts: number[]; // naturals by kind (0..33)
  jokers: number;
  melds: { type: string }[];
}

export interface AiCtx {
  view: PlayerView;
  rules: RulesConfig;
  tiles: TileSet;
  jokerKind: Kind | undefined;
  /** Copies of each kind not visible to this player (could still be drawn or held by others). */
  unseen: number[];
  /** Jokers not yet visible to this player. */
  unseenJokers: number;
}

export function makeCtx(view: PlayerView, rules: RulesConfig): AiCtx {
  const tiles = buildTileSet(rules);
  const jokerKind = view.jokerIndicator !== undefined ? tiles.kindOf[view.jokerIndicator] : undefined;
  const seen = new Array<number>(KINDS.length).fill(0);
  const see = (t: TileId) => seen[tiles.kindOf[t]!]!++;
  view.myHand.concealed.forEach(see);
  view.myHand.melds.forEach((m) => m.tiles.forEach(see));
  view.players.forEach((p, seat) => {
    p.discards.forEach(see);
    if (seat !== view.seat) p.melds.forEach((m) => m.tiles.forEach(see));
  });
  if (view.jokerIndicator !== undefined) see(view.jokerIndicator);
  const unseen = KINDS.map((k) => Math.max(0, (tiles.idsByKind[k.kind]?.length ?? 0) - seen[k.kind]!));
  let unseenJokers = 0;
  if (jokerKind !== undefined) {
    unseenJokers = unseen[jokerKind]!; // the indicator is already counted as seen
    unseen[jokerKind] = 0; // drawing one is a joker, handled separately
  }
  return { view, rules, tiles, jokerKind, unseen, unseenJokers };
}

export function shapeOf(ctx: AiCtx, concealed: readonly TileId[], melds: readonly Pick<Meld, 'type'>[]): HandShape {
  const counts = new Array<number>(PLAYABLE_SLOTS).fill(0);
  let jokers = 0;
  for (const t of concealed) {
    if (ctx.view.jokerIds.includes(t)) jokers++;
    else counts[ctx.tiles.kindOf[t]!]!++;
  }
  return { counts, jokers, melds: melds.map((m) => ({ type: m.type })) };
}

export function shanten(ctx: AiCtx, h: HandShape): number {
  const std = standardShanten(h.counts, h.jokers, h.melds.length);
  const sp = sieteParesShanten(h.counts, h.jokers, h.melds, ctx.rules.sietePares);
  return Math.min(std, sp);
}

export const withoutKind = (h: HandShape, k: Kind): HandShape => {
  const counts = [...h.counts];
  counts[k]!--;
  return { ...h, counts };
};

export const withKind = (h: HandShape, k: Kind): HandShape => {
  const counts = [...h.counts];
  counts[k]!++;
  return { ...h, counts };
};

/** Unseen tiles that would lower shanten if drawn into `h` (a hand waiting to draw). */
export function ukeire(ctx: AiCtx, h: HandShape, base = shanten(ctx, h)): number {
  if (base < 0) return 0;
  let n = 0;
  for (let k = 0; k < PLAYABLE_SLOTS; k++) {
    if (ctx.unseen[k]! === 0 || ctx.tiles.roleOf[k] !== 'playable') continue;
    if (shanten(ctx, withKind(h, k)) < base) n += ctx.unseen[k]!;
  }
  return n + ctx.unseenJokers; // a joker always helps
}
