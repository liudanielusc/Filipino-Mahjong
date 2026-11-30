import type { Kind } from '../../rules/catalog';
import type { TileId } from '../../rules/tileset';

/** Rack order: jokers first (they go anywhere), then characters, dots, bamboo, honors by rank. */
export function sortHandTiles(tiles: readonly TileId[], kindOf: (t: TileId) => Kind, isJoker: (t: TileId) => boolean): TileId[] {
  return [...tiles].sort((a, b) => Number(isJoker(b)) - Number(isJoker(a)) || kindOf(a) - kindOf(b) || a - b);
}
