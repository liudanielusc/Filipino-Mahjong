// Builders for scripted walls: put exact tiles where the deal and the flower wall will reach them.

import type { Kind } from '../../src/rules/catalog';
import type { RulesConfig } from '../../src/rules/schema';
import { buildTileSet, type TileId } from '../../src/rules/tileset';
import { parseKinds, pickTiles } from '../../src/engine/notation';
import type { Seat } from '../../src/engine/seating';

/** Front-of-wall draw order that deals `hands[seat]` to each seat (the máno's hand has 17). */
export function dealOrder(hands: Kind[][], dealer: Seat): Kind[] {
  const out: Kind[] = [];
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 4; i++) {
      const seat = (dealer + i) % 4;
      out.push(...hands[seat]!.slice(pass * 8, pass * 8 + 8));
    }
  }
  out.push(hands[dealer]![16]!);
  return out;
}

export interface ScriptSpec {
  /** Notation for each seat's dealt hand, indexed by seat (16 tiles, 17 for the máno). */
  hands?: [string, string, string, string];
  dealer?: Seat;
  /** Tiles drawn from the flower wall, in the order they will be drawn. */
  back?: string;
  /** Tiles placed just before the `back` block (closest to the flower wall first). */
  nearBack?: string;
}

/** A full wall order. Unscripted tiles fill the middle in id order (deterministic). */
export function scriptedWall(rules: RulesConfig, spec: ScriptSpec): TileId[] {
  const set = buildTileSet(rules);
  const used = new Set<TileId>();
  const dealer = spec.dealer ?? 0;
  let front: TileId[] = [];
  if (spec.hands) {
    const hands = spec.hands.map(parseKinds);
    hands.forEach((h, seat) => {
      const want = seat === dealer ? 17 : 16;
      if (h.length !== want) throw new Error(`seat ${seat} hand has ${h.length} tiles, expected ${want}`);
    });
    front = pickTiles(set, dealOrder(hands, dealer), used);
  }
  const back = pickTiles(set, parseKinds(spec.back ?? ''), used);
  const nearBack = pickTiles(set, parseKinds(spec.nearBack ?? ''), used);
  const middle = Array.from({ length: set.size }, (_, i) => i).filter((t) => !used.has(t));
  return [...front, ...middle, ...[...nearBack].reverse(), ...[...back].reverse()];
}
