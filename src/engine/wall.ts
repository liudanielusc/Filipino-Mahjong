// The wall as a linear sequence in draw order.
// tiles[front] is the next tile from the draw wall; tiles[back - 1] is the next tile from the
// flower wall (the far end, used for flower replacements and kang gifts). The hand is exhausted
// when the two ends meet (less any reserved tiles).
//
// Physically the 144 tiles sit in 4 walls of 18 two-tile stacks. `breakWall` records where the
// máno's dice broke it so the UI can draw it; the linear order is the ring rotated to that point.

import type { DiceRoll } from './dice';
import { diceTotal } from './dice';
import { type Rng, shuffleInPlace } from './rng';
import { type Seat, nextSeat } from './seating';
import type { TileId, TileSet } from '../rules/tileset';

export interface Wall {
  tiles: TileId[];
  front: number;
  back: number; // exclusive
  reserved: number;
}

export interface WallBreak {
  dice: DiceRoll;
  /** Seat whose wall segment was broken. */
  wallSeat: Seat;
  /** Stacks counted along that wall before the break. */
  stack: number;
  /** Index of the first draw-wall stack in the ring of stacks. */
  ringStartStack: number;
  stacksPerWall: number;
}

/**
 * Wall selection: count walls counter-clockwise starting with the máno's own wall as 1.
 * If the count lands on the máno's own wall and that is forbidden, move on to the next wall.
 */
export function breakWall(dice: DiceRoll, dealer: Seat, tileCount: number, forbidOwnWall: boolean): WallBreak {
  const total = diceTotal(dice);
  let wallSeat = ((dealer + total - 1) % 4) as Seat;
  if (forbidOwnWall && wallSeat === dealer) wallSeat = nextSeat(dealer);
  const stacks = Math.ceil(tileCount / 2);
  const stacksPerWall = Math.floor(stacks / 4);
  const stack = Math.min(total, stacksPerWall);
  return { dice, wallSeat, stack, ringStartStack: (wallSeat * stacksPerWall + stack) % stacks, stacksPerWall };
}

/** Shuffle every tile into the ring, then rotate so the draw wall starts at the break. */
export function buildWall(tiles: TileSet, rng: Rng, brk: WallBreak, reserved: number): Wall {
  const ring = shuffleInPlace(Array.from({ length: tiles.size }, (_, i) => i), rng);
  const offset = (brk.ringStartStack * 2) % ring.length;
  const linear = ring.slice(offset).concat(ring.slice(0, offset));
  return { tiles: linear, front: 0, back: linear.length, reserved };
}

/** A wall in an exact order (tests, tutorials, replays of scripted hands). */
export function wallFromOrder(order: readonly TileId[], reserved = 0): Wall {
  if (new Set(order).size !== order.length) throw new Error('wallFromOrder: duplicate tile ids');
  return { tiles: [...order], front: 0, back: order.length, reserved };
}

export const tilesLeft = (w: Wall): number => Math.max(0, w.back - w.front);
export const drawableLeft = (w: Wall): number => Math.max(0, w.back - w.front - w.reserved);
export const isExhausted = (w: Wall): boolean => drawableLeft(w) <= 0;

export function drawFront(w: Wall): TileId | null {
  if (isExhausted(w)) return null;
  return w.tiles[w.front++] ?? null;
}

export function drawBack(w: Wall): TileId | null {
  if (isExhausted(w)) return null;
  w.back--;
  return w.tiles[w.back] ?? null;
}

/** Take `n` tiles from the front (used while dealing). */
export function drawFrontMany(w: Wall, n: number): TileId[] {
  const out: TileId[] = [];
  for (let i = 0; i < n; i++) {
    const t = drawFront(w);
    if (t === null) throw new Error('Wall ran out during the deal');
    out.push(t);
  }
  return out;
}

/** Remove one specific live tile from the wall (flipped indicator or flower). */
export function removeFromWall(w: Wall, tile: TileId): void {
  const i = w.tiles.indexOf(tile, w.front);
  if (i < 0 || i >= w.back) throw new Error(`Tile ${tile} is not in the live wall`);
  w.tiles.splice(i, 1);
  w.back--;
}

/** Live tile ids in draw order (front first). */
export const liveTiles = (w: Wall): TileId[] => w.tiles.slice(w.front, w.back);
