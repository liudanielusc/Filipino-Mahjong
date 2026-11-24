import { describe, expect, it } from 'vitest';
import { KINDS, KIND_COUNT, isBonus, isHonor, isSuited, kindInfo, rankOf, suitOf, suitedKind } from '../../src/rules/catalog';
import { buildTileSet, isFlowerTile, roleOfKind } from '../../src/rules/tileset';
import { CLASSIC_NO_JOKER, PINOY_STANDARD, VISAYAN } from '../../src/rules/presets';
import { customizeRules } from '../../src/rules/merge';
import { formatKinds, parseKinds, pickTiles, tileCode } from '../../src/engine/notation';

describe('tile catalog', () => {
  it('has 42 kinds with unique codes and the standard copy counts', () => {
    expect(KINDS).toHaveLength(KIND_COUNT);
    expect(new Set(KINDS.map((k) => k.code)).size).toBe(KIND_COUNT);
    expect(KINDS.reduce((n, k) => n + k.copies, 0)).toBe(144);
    KINDS.forEach((k, i) => expect(k.kind).toBe(i));
  });

  it('classifies kinds', () => {
    expect(isSuited(0) && isSuited(26) && !isSuited(27)).toBe(true);
    expect(isHonor(27) && isHonor(33) && !isHonor(34)).toBe(true);
    expect(isBonus(34) && isBonus(41) && !isBonus(33)).toBe(true);
    expect(suitedKind('p', 5)).toBe(13);
    expect(suitOf(13)).toBe('p');
    expect(rankOf(13)).toBe(5);
    expect(kindInfo(13).name).toBe('5 Dots');
    expect(kindInfo(31).glyph).toBe('中');
    expect(() => kindInfo(42)).toThrow();
  });
});

describe('tile set by ruleset', () => {
  it('Pinoy Standard: 144 tiles, 108 playable suited, 36 flowers (winds and dragons included)', () => {
    const set = buildTileSet(PINOY_STANDARD);
    expect(set.size).toBe(144);
    expect(set.flowerCount).toBe(36);
    expect(set.playableKinds).toHaveLength(27);
    expect(set.kindOf.filter((k) => isSuited(k))).toHaveLength(108);
    expect(roleOfKind(27, PINOY_STANDARD)).toBe('flower');
    expect(roleOfKind(31, PINOY_STANDARD)).toBe('flower');
    set.idsByKind.forEach((ids, kind) => expect(ids).toHaveLength(KINDS[kind]!.copies));
  });

  it('Visayan: honors are playable, only 8 flowers', () => {
    const set = buildTileSet(VISAYAN);
    expect(set.size).toBe(144);
    expect(set.flowerCount).toBe(8);
    expect(set.playableKinds).toHaveLength(34);
    expect(roleOfKind(30, VISAYAN)).toBe('playable');
  });

  it('can drop flowers and seasons', () => {
    const noBonus = customizeRules(CLASSIC_NO_JOKER, { tiles: { includeFlowers: false, includeSeasons: false } });
    const set = buildTileSet(noBonus);
    expect(set.size).toBe(136);
    expect(set.flowerCount).toBe(28);
    expect(set.idsByKind[34]).toHaveLength(0);
    expect(roleOfKind(40, noBonus)).toBe('absent');
  });

  it('tile ids are dense and map back to their kind', () => {
    const set = buildTileSet(PINOY_STANDARD);
    set.idsByKind.forEach((ids, kind) => ids.forEach((id) => expect(set.kindOf[id]).toBe(kind)));
    expect(isFlowerTile(set, set.idsByKind[27]![0]!)).toBe(true);
    expect(isFlowerTile(set, 0)).toBe(false);
  });
});

describe('notation', () => {
  it('parses suits, honors and flowers', () => {
    expect(parseKinds('123m 5p 9s')).toEqual([0, 1, 2, 13, 26]);
    expect(parseKinds('1234z 567z')).toEqual([27, 28, 29, 30, 31, 32, 33]);
    expect(parseKinds('18f')).toEqual([34, 41]);
    expect(formatKinds(parseKinds('11m5z'))).toBe('1m 1m 5z');
    expect(tileCode(13)).toBe('5p');
  });

  it('rejects bad notation', () => {
    expect(() => parseKinds('0m')).toThrow();
    expect(() => parseKinds('8z')).toThrow();
    expect(() => parseKinds('12')).toThrow();
    expect(() => parseKinds('m')).toThrow();
    expect(() => parseKinds('5x')).toThrow();
  });

  it('picks distinct physical copies and refuses a fifth', () => {
    const set = buildTileSet(PINOY_STANDARD);
    const ids = pickTiles(set, parseKinds('1111m'));
    expect(new Set(ids).size).toBe(4);
    expect(() => pickTiles(set, parseKinds('11111m'))).toThrow(/No free copy/);
  });
});
