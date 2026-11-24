// Tile notation for tests, fixtures and logs: digits followed by a suit letter.
//   123m 456p 789s   suited (m = characters, p = dots, s = bamboo)
//   1234z            winds E S W N;  567z dragons Red Green White
//   1234f            flowers;  5678f seasons
// Spaces are ignored. "J" (a joker of the hand's joker kind) is handled by the solver in Phase 3.

import { KINDS, type Kind } from '../rules/catalog';
import type { TileId, TileSet } from '../rules/tileset';

const OFFSET: Record<string, number> = { m: 0, p: 9, s: 18, z: 27, f: 34 };
const MAX_RANK: Record<string, number> = { m: 9, p: 9, s: 9, z: 7, f: 8 };

export function parseKinds(notation: string): Kind[] {
  const out: Kind[] = [];
  let pending: number[] = [];
  for (const ch of notation.replace(/\s+/g, '')) {
    if (ch >= '0' && ch <= '9') {
      pending.push(Number(ch));
      continue;
    }
    const offset = OFFSET[ch];
    if (offset === undefined) throw new SyntaxError(`Unknown tile suit "${ch}" in "${notation}"`);
    if (pending.length === 0) throw new SyntaxError(`Suit "${ch}" has no ranks in "${notation}"`);
    for (const r of pending) {
      if (r < 1 || r > MAX_RANK[ch]!) throw new SyntaxError(`Rank ${r}${ch} out of range in "${notation}"`);
      out.push(offset + r - 1);
    }
    pending = [];
  }
  if (pending.length) throw new SyntaxError(`Ranks without a suit at the end of "${notation}"`);
  return out;
}

export const tileCode = (kind: Kind): string => KINDS[kind]?.code ?? '?';

export const formatKinds = (kinds: readonly Kind[]): string => kinds.map(tileCode).join(' ');

/**
 * Pick physical tile ids for the given kinds, never reusing an id from `used`.
 * Throws if the set has no free copy left.
 */
export function pickTiles(set: TileSet, kinds: readonly Kind[], used: Set<TileId> = new Set()): TileId[] {
  return kinds.map((k) => {
    const id = set.idsByKind[k]?.find((t) => !used.has(t));
    if (id === undefined) throw new Error(`No free copy of ${tileCode(k)} left in this tile set`);
    used.add(id);
    return id;
  });
}
