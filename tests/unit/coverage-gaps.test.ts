// Behaviour tests for branches the coverage report showed untested (storage fallbacks, rules-text
// variants, statistics edge cases, catalog guards). Each asserts real behaviour, not just execution.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserStore, createPlatformStore, memoryStore } from '../../src/persistence/storage';
import { describeJokers, describeRules } from '../../src/rules/describe';
import { customizeRules } from '../../src/rules/merge';
import { CLASSIC_NO_JOKER, PINOY_STANDARD, VISAYAN } from '../../src/rules/presets';
import { kindInfo, rankOf, suitOf, suitedKind } from '../../src/rules/catalog';
import { emptyStats, summarize } from '../../src/stats/stats';

afterEach(() => vi.unstubAllGlobals());

describe('storage fallbacks', () => {
  it('uses localStorage when present', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) },
    });
    const s = browserStore();
    s.set('a', '1');
    expect(data.get('a')).toBe('1');
    expect(s.get('a')).toBe('1');
    s.remove('a');
    expect(s.get('a')).toBeNull();
  });

  it('keeps working in memory when storage throws (private mode, quota)', () => {
    vi.stubGlobal('window', {
      localStorage: { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('quota'); }, removeItem: () => { throw new Error('blocked'); } },
    });
    const s = browserStore();
    s.set('k', 'v');
    expect(s.get('k')).toBe('v');
    s.remove('k');
    expect(s.get('k')).toBeNull();
  });

  it('works with no window at all', () => {
    vi.stubGlobal('window', undefined);
    const s = browserStore();
    s.set('x', 'y');
    expect(s.get('x')).toBe('y');
  });

  it('chooses the browser store on the web', async () => {
    vi.stubGlobal('window', { localStorage: undefined });
    const s = await createPlatformStore();
    s.set('w', 'z');
    expect(s.get('w')).toBe('z');
  });

  it('memoryStore starts from initial data', () => {
    expect(memoryStore({ a: 'b' }).get('a')).toBe('b');
  });
});

describe('rules text variants', () => {
  const text = (r: Parameters<typeof describeRules>[0]) => describeRules(r).flatMap((s) => s.items).join('\n');

  it('covers every joker option', () => {
    const j = describeJokers(customizeRules(PINOY_STANDARD, {
      joker: { revealTiming: 'beforeFlowers', flippedFlowersToDealer: false, allowInClaims: true, allowInSecretKang: true, allowInDiscardWin: false, allowInSietePares: false, discard: 'allowed', voidsWaitBonuses: false, exchange: 'onOwnTurn', allowInExposedMelds: true },
    })).items.join('\n');
    expect(j).toMatch(/before flowers are replaced/);
    expect(j).not.toMatch(/go to the máno/);
    expect(j).toMatch(/may be used to claim/);
    expect(j).toMatch(/may include jokers/);
    expect(j).toMatch(/only count as their own tile/);
    expect(j).toMatch(/discarded and claimed like any tile/);
    expect(j).toMatch(/swap the real tile/);
    expect(j).not.toMatch(/cancels the waiting bonuses/);
    expect(describeJokers(VISAYAN).items.join(' ')).toMatch(/including winds and dragons/);
  });

  it('covers table, dealer and length options', () => {
    const t = text(customizeRules(CLASSIC_NO_JOKER, {
      sietePares: { enabled: false },
      claims: { multipleWin: 'all' },
      kang: { robAdded: false, claimedPaidBy: 'discarder', addFromDiscard: true },
      dealer: { retainOnWin: false, retainOnDraw: false, rotation: 'winnerDeals', bonus: 4, streakBonus: 1 },
      match: { length: 'hands', hands: 8 },
      jaiAlai: { sidePot: true },
      scoring: { perFlower: 1, cap: 20 },
    }));
    for (const re of [/Siete pares is not played/, /Everyone who can win/, /cannot be robbed/, /only by the discarder/, /a discard may also be added/,
      /always moves on/, /winner deals next/, /deal passes on/, /8 hands/, /Jai alai bonus/, /Each flower held/, /capped at 5 units/, /máno wins or pays 1 unit extra plus ¼ units per streak/]) {
      expect(t).toMatch(re);
    }
    expect(text(customizeRules(PINOY_STANDARD, { match: { length: 'eastSouth' } }))).toMatch(/East and South/);
    expect(text(customizeRules(PINOY_STANDARD, { match: { length: 'full' } }))).toMatch(/All four wind rounds/);
    expect(text(customizeRules(PINOY_STANDARD, { sietePares: { setType: 'pung', quadAsTwoPairs: 'never' } }))).toMatch(/seven pairs plus one pung\./);
  });

  it('says when a table has no instant payouts', () => {
    const none = customizeRules(CLASSIC_NO_JOKER, {
      scoring: { table: { instants: { kang: { enabled: false }, secret: { enabled: false }, sagasa: { enabled: false }, thirteenFlowers: { enabled: false }, noFlowersAtDeal: { enabled: false } } } },
    });
    expect(describeRules(none).find((s) => s.id === 'instants')!.items).toEqual(['No instant payouts at this table.']);
  });
});

describe('statistics summary edge cases', () => {
  it('reports dashes, not NaN, before anything is played', () => {
    const s = summarize(emptyStats());
    for (const v of Object.values(s)) expect(Number.isNaN(v as number)).toBe(false);
    expect(s.gameWinRate).toBeNull();
    expect(s.avgNetPerHand).toBeNull();
    expect(s.avgGameMinutes).toBeNull();
  });
});

describe('catalog guards', () => {
  it('rejects impossible kinds and ranks', () => {
    expect(() => kindInfo(-1)).toThrow();
    expect(() => suitedKind('m', 0)).toThrow();
    expect(() => suitedKind('p', 10)).toThrow();
    expect(suitOf(30)).toBeUndefined();
    expect(rankOf(31)).toBe(1);
  });
});
