import { describe, expect, it } from 'vitest';
import { describeJokers, describeRules } from '../../src/rules/describe';
import { customizeRules } from '../../src/rules/merge';
import { CLASSIC_NO_JOKER, PINOY_STANDARD, PRESETS, VISAYAN } from '../../src/rules/presets';
import { DOLLAR_TABLE } from '../../src/rules/scoringTables';

const text = (r: Parameters<typeof describeRules>[0]) => describeRules(r).flatMap((s) => s.items).join('\n');

describe('generated rules text', () => {
  it('produces every section for every preset', () => {
    for (const p of PRESETS) {
      const ids = describeRules(p).map((s) => s.id);
      expect(ids).toEqual(['tiles', 'hand', 'turns', 'kongs', 'jokers', 'scoring', 'instants', 'dealer']);
      describeRules(p).forEach((s) => expect(s.items.length).toBeGreaterThan(0));
    }
  });

  it('describes the default table accurately', () => {
    const t = text(PINOY_STANDARD);
    expect(t).toContain('144 tiles');
    expect(t).toContain('36 bonus tiles');
    expect(t).toContain('other 3 copies of that tile are jokers');
    expect(t).toContain('Jokers cannot be discarded');
    expect(t).toContain('Escalera: +½ units');
    expect(t).toContain('the discarder pays 2× the hand value, the others 1×');
    expect(t).toContain('Kang: ¼ units from each player');
    expect(t).toContain('One wind round (East)');
    expect(t).not.toContain('Beauty'); // Visayan-only payouts are not listed at a standard table
  });

  it('follows the config when rules change', () => {
    expect(describeJokers(CLASSIC_NO_JOKER).items).toEqual(['This table plays without jokers.']);
    expect(text(VISAYAN)).toContain('Only 8 bonus tiles');
    expect(text(VISAYAN)).toContain('Beauty');
    const custom = customizeRules(PINOY_STANDARD, {
      joker: { liveCopies: 4, discard: 'allowedDead' },
      scoring: { table: DOLLAR_TABLE, minHandValue: 8, doublesRule: true },
      match: { length: 'jaiAlai' },
    });
    const t = text(custom);
    expect(t).toContain('All 4 copies');
    expect(t).toContain('A discarded joker is dead');
    expect(t).toContain('at least 2 units');
    expect(t).toContain('Doubles rolled');
    expect(t).toContain('Before the 5th: +1 unit flat');
    expect(t).toContain('Jai alai: first to 5 markers');
  });
});
