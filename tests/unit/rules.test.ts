import { describe, expect, it } from 'vitest';
import { CLASSIC_NO_JOKER, DEFAULT_PRESET_ID, PINOY_STANDARD, PRESETS, VISAYAN, getPreset } from '../../src/rules/presets';
import { customizeRules, deepMerge } from '../../src/rules/merge';
import { validateRules } from '../../src/rules/validate';
import { BIG_AMBITIONS, CLASSIC_FAMILY, DOLLAR_TABLE, SCORING_TABLES, formatUnits, getScoringTable } from '../../src/rules/scoringTables';

describe('presets', () => {
  it('every shipped preset validates with no errors or warnings', () => {
    for (const p of PRESETS) expect(validateRules(p), p.id).toEqual({ errors: [], warnings: [] });
  });

  it('default preset follows the approved decisions D1–D4', () => {
    expect(DEFAULT_PRESET_ID).toBe('pinoyStandard');
    expect(PINOY_STANDARD.joker.enabled).toBe(true); // D1
    expect(PINOY_STANDARD.joker.liveCopies).toBe(3);
    expect(PINOY_STANDARD.scoring.table.id).toBe('classicFamily'); // D2
    expect(PINOY_STANDARD.match.length).toBe('east'); // D3
    expect(PINOY_STANDARD.sietePares.setType).toBe('any'); // D4
    expect(PINOY_STANDARD.tiles.honors).toBe('flower');
  });

  it('presets differ only where intended and are frozen', () => {
    expect(CLASSIC_NO_JOKER.joker.enabled).toBe(false);
    expect(CLASSIC_NO_JOKER.tiles).toEqual(PINOY_STANDARD.tiles);
    expect(VISAYAN.tiles.honors).toBe('playable');
    expect(VISAYAN.visayan).toEqual({ beauty: true, news: true });
    expect(VISAYAN.scoring.table.instants.thirteenFlowers.enabled).toBe(false);
    expect(PINOY_STANDARD.scoring.table.instants.thirteenFlowers.enabled).toBe(true); // override did not leak
    expect(Object.isFrozen(PINOY_STANDARD.joker)).toBe(true);
    expect(getPreset('visayan')).toBe(VISAYAN);
    expect(getPreset('nope')).toBeUndefined();
  });
});

describe('custom presets', () => {
  it('deep-merges sparse overrides without touching the base', () => {
    const custom = customizeRules(PINOY_STANDARD, { joker: { liveCopies: 4 }, match: { length: 'full' } }, { id: 'mine', name: 'Mine' });
    expect(custom.joker.liveCopies).toBe(4);
    expect(custom.joker.enabled).toBe(true);
    expect(custom.match.length).toBe('full');
    expect(custom.id).toBe('mine');
    expect(PINOY_STANDARD.joker.liveCopies).toBe(3);
    expect(Object.isFrozen(custom)).toBe(false);
  });

  it('replaces arrays and primitives rather than merging them', () => {
    expect(deepMerge({ a: [1, 2], b: { c: 1, d: 2 } }, { a: [3], b: { d: 5 } })).toEqual({ a: [3], b: { c: 1, d: 5 } });
  });
});

describe('validateRules', () => {
  const errorsOf = (o: Parameters<typeof customizeRules>[1]) => validateRules(customizeRules(PINOY_STANDARD, o)).errors;

  it('rejects joker exchange without exposed jokers', () => {
    expect(errorsOf({ joker: { exchange: 'onOwnTurn' } })).toHaveLength(1);
    expect(errorsOf({ joker: { exchange: 'onOwnTurn', allowInExposedMelds: true } })).toHaveLength(0);
  });

  it('rejects Beauty/NEWS without playable honors', () => {
    expect(errorsOf({ visayan: { beauty: true } })[0]).toMatch(/Beauty and NEWS/);
  });

  it('rejects winner-deals with a wind-round length', () => {
    expect(errorsOf({ dealer: { rotation: 'winnerDeals' } })[0]).toMatch(/Winner deals/);
    expect(errorsOf({ dealer: { rotation: 'winnerDeals' }, match: { length: 'hands', hands: 8 } })).toHaveLength(0);
  });

  it('rejects bad numbers', () => {
    expect(errorsOf({ match: { length: 'hands', hands: 0 } })).toHaveLength(1);
    expect(errorsOf({ wall: { reservedTiles: -1 } })).toHaveLength(1);
    expect(errorsOf({ dealer: { bonus: 1.5 } })).toHaveLength(1);
    expect(errorsOf({ scoring: { cap: 0 } })).toHaveLength(1);
    expect(errorsOf({ scoring: { table: { ambitions: { escalera: { value: -2 } } } } })).toHaveLength(1);
  });

  it('rejects an honor joker that may only stand for suited tiles', () => {
    expect(validateRules(customizeRules(VISAYAN, { joker: { substitutes: 'suited' } })).errors).toHaveLength(1);
  });

  it('warns about rules that can never trigger', () => {
    const v = validateRules(customizeRules(VISAYAN, { scoring: { table: { instants: { thirteenFlowers: { enabled: true } } } } }));
    expect(v.errors).toHaveLength(0);
    expect(v.warnings[0]).toMatch(/Thirteen flowers/);
    expect(validateRules(customizeRules(CLASSIC_NO_JOKER, { scoring: { table: { ambitions: { noJoker: { enabled: true } } } } })).warnings).toHaveLength(1);
  });
});

describe('scoring tables', () => {
  it('Classic Family matches RULES.md §8.1 in quarter-units', () => {
    const a = CLASSIC_FAMILY.ambitions;
    expect([a.base.value, a.escalera.value, a.sietePares.value, a.fullFlush.value, a.bisaklat.value, a.quickWin.value]).toEqual([4, 2, 2, 2, 4, 4]);
    expect([a.allChow, a.allPung, a.allUp, a.allDown, a.single, a.backToBack, a.paningit, a.noFlowersAtWin].every((e) => e.enabled && e.value === 1)).toBe(true);
    expect(a.edge.enabled || a.hardest.enabled).toBe(false);
    const i = CLASSIC_FAMILY.instants;
    expect([i.kang.value, i.secret.value, i.sagasa.value, i.thirteenFlowers.value, i.noFlowersAtDeal.value]).toEqual([1, 2, 2, 1, 1]);
  });

  it('the other tables carry their documented amounts', () => {
    expect(BIG_AMBITIONS.ambitions.sietePares.value).toBe(4);
    expect(BIG_AMBITIONS.ambitions.hardest.value).toBe(2);
    expect(BIG_AMBITIONS.instants.oneFlowerAtDeal.enabled).toBe(true);
    expect(DOLLAR_TABLE.ambitions.base.value + DOLLAR_TABLE.ambitions.bisaklat.value).toBe(80); // $20
    expect(DOLLAR_TABLE.ambitions.quickWin.flat).toBe(true);
    expect(SCORING_TABLES.map((t) => t.id)).toEqual(['classicFamily', 'bigAmbitions', 'dollarTable']);
    expect(getScoringTable('dollarTable')).toBe(DOLLAR_TABLE);
  });

  it('formats quarter-units', () => {
    expect([formatUnits(0), formatUnits(1), formatUnits(2), formatUnits(7), formatUnits(8), formatUnits(-6)]).toEqual(['0', '¼', '½', '1¾', '2', '−1½']);
  });
});
