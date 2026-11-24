// Builds the physical tile set (TileId → Kind) for a ruleset and answers "what role does this
// kind play?". TileIds are dense: 0..size-1. Results are memoized per tile configuration.

import { KINDS, type Kind, isBonus, isHonor, isSuited } from './catalog';
import type { RulesConfig } from './schema';

export type TileId = number;
export type TileRole = 'playable' | 'flower' | 'absent';

export interface TileSet {
  readonly size: number;
  readonly kindOf: readonly Kind[]; // index: TileId
  readonly idsByKind: readonly (readonly TileId[])[]; // index: Kind
  readonly roleOf: readonly TileRole[]; // index: Kind
  readonly flowerCount: number;
  readonly playableKinds: readonly Kind[];
}

export function roleOfKind(kind: Kind, rules: Pick<RulesConfig, 'tiles'>): TileRole {
  if (isSuited(kind)) return 'playable';
  if (isHonor(kind)) return rules.tiles.honors === 'playable' ? 'playable' : 'flower';
  if (isBonus(kind)) {
    const included = kind < 38 ? rules.tiles.includeFlowers : rules.tiles.includeSeasons;
    return included ? 'flower' : 'absent';
  }
  return 'absent';
}

const cache = new Map<string, TileSet>();

export function buildTileSet(rules: Pick<RulesConfig, 'tiles'>): TileSet {
  const key = `${rules.tiles.honors}|${rules.tiles.includeFlowers}|${rules.tiles.includeSeasons}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const kindOf: Kind[] = [];
  const idsByKind: TileId[][] = KINDS.map(() => []);
  const roleOf = KINDS.map((k) => roleOfKind(k.kind, rules));
  for (const info of KINDS) {
    if (roleOf[info.kind] === 'absent') continue;
    for (let c = 0; c < info.copies; c++) {
      idsByKind[info.kind]!.push(kindOf.length);
      kindOf.push(info.kind);
    }
  }
  const set: TileSet = Object.freeze({
    size: kindOf.length,
    kindOf: Object.freeze(kindOf),
    idsByKind: Object.freeze(idsByKind.map((ids) => Object.freeze(ids))),
    roleOf: Object.freeze(roleOf),
    flowerCount: kindOf.filter((k) => roleOf[k] === 'flower').length,
    playableKinds: Object.freeze(KINDS.filter((k) => roleOf[k.kind] === 'playable').map((k) => k.kind)),
  });
  cache.set(key, set);
  return set;
}

export function isFlowerTile(set: TileSet, id: TileId): boolean {
  return set.roleOf[set.kindOf[id] ?? -1] === 'flower';
}
