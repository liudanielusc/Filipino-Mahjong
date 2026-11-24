// Tile catalog: every tile kind that can exist in a 144-tile set.
// This module only describes kinds. Which kinds are played, which count as flowers and how many
// copies go in the wall is decided by the rules config (see tileset.ts). UI components never
// hard-code tile identities.

export type Kind = number; // 0..41
export type Suit = 'm' | 'p' | 's'; // characters 萬, dots 筒, bamboo 索
export type Group = 'characters' | 'dots' | 'bamboo' | 'wind' | 'dragon' | 'flower' | 'season';

export interface KindInfo {
  readonly kind: Kind;
  readonly group: Group;
  readonly suit?: Suit;
  readonly rank?: number; // 1..9 for suited, 1..4 for winds/flowers/seasons, 1..3 for dragons
  readonly code: string; // notation code, e.g. "5p", "1z", "3f"
  readonly name: string; // English name for accessibility and logs
  readonly glyph: string; // Chinese glyph(s) for the tile face
  readonly copies: number; // physical copies in a standard set
}

export const KIND_COUNT = 42;
export const SUITS: readonly Suit[] = ['m', 'p', 's'];
export const SUITED_KIND_COUNT = 27;

export const WIND_KINDS: readonly Kind[] = [27, 28, 29, 30]; // E S W N
export const DRAGON_KINDS: readonly Kind[] = [31, 32, 33]; // 中 Red, 發 Green, 白 White
export const FLOWER_KINDS: readonly Kind[] = [34, 35, 36, 37]; // 梅 蘭 竹 菊
export const SEASON_KINDS: readonly Kind[] = [38, 39, 40, 41]; // 春 夏 秋 冬

const SUIT_GROUP: Record<Suit, Group> = { m: 'characters', p: 'dots', s: 'bamboo' };
const SUIT_NAME: Record<Suit, string> = { m: 'Characters', p: 'Dots', s: 'Bamboo' };
const CHINESE_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const SUIT_GLYPH: Record<Suit, string> = { m: '萬', p: '筒', s: '索' };

function buildKinds(): KindInfo[] {
  const out: KindInfo[] = [];
  SUITS.forEach((suit, si) => {
    for (let rank = 1; rank <= 9; rank++) {
      out.push({
        kind: si * 9 + rank - 1,
        group: SUIT_GROUP[suit],
        suit,
        rank,
        code: `${rank}${suit}`,
        name: `${rank} ${SUIT_NAME[suit]}`,
        glyph: `${CHINESE_NUMERALS[rank - 1]}${SUIT_GLYPH[suit]}`,
        copies: 4,
      });
    }
  });
  const winds: [string, string][] = [['East', '東'], ['South', '南'], ['West', '西'], ['North', '北']];
  winds.forEach(([name, glyph], i) => out.push({ kind: 27 + i, group: 'wind', rank: i + 1, code: `${i + 1}z`, name: `${name} Wind`, glyph, copies: 4 }));
  const dragons: [string, string][] = [['Red', '中'], ['Green', '發'], ['White', '白']];
  dragons.forEach(([name, glyph], i) => out.push({ kind: 31 + i, group: 'dragon', rank: i + 1, code: `${i + 5}z`, name: `${name} Dragon`, glyph, copies: 4 }));
  const flowers: [string, string][] = [['Plum', '梅'], ['Orchid', '蘭'], ['Bamboo Flower', '竹'], ['Chrysanthemum', '菊']];
  flowers.forEach(([name, glyph], i) => out.push({ kind: 34 + i, group: 'flower', rank: i + 1, code: `${i + 1}f`, name, glyph, copies: 1 }));
  const seasons: [string, string][] = [['Spring', '春'], ['Summer', '夏'], ['Autumn', '秋'], ['Winter', '冬']];
  seasons.forEach(([name, glyph], i) => out.push({ kind: 38 + i, group: 'season', rank: i + 1, code: `${i + 5}f`, name, glyph, copies: 1 }));
  return out;
}

export const KINDS: readonly KindInfo[] = Object.freeze(buildKinds());

export function kindInfo(kind: Kind): KindInfo {
  const info = KINDS[kind];
  if (!info) throw new RangeError(`Unknown tile kind ${kind}`);
  return info;
}

export const isSuited = (kind: Kind): boolean => kind >= 0 && kind < SUITED_KIND_COUNT;
export const isWind = (kind: Kind): boolean => kind >= 27 && kind <= 30;
export const isDragon = (kind: Kind): boolean => kind >= 31 && kind <= 33;
export const isHonor = (kind: Kind): boolean => kind >= 27 && kind <= 33;
export const isBonus = (kind: Kind): boolean => kind >= 34 && kind <= 41; // flowers + seasons

export function suitedKind(suit: Suit, rank: number): Kind {
  if (rank < 1 || rank > 9) throw new RangeError(`Rank ${rank} out of range`);
  return SUITS.indexOf(suit) * 9 + rank - 1;
}

export function suitOf(kind: Kind): Suit | undefined {
  return isSuited(kind) ? SUITS[Math.floor(kind / 9)] : undefined;
}

export function rankOf(kind: Kind): number {
  return kindInfo(kind).rank ?? 0;
}
