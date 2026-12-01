// Rules that had no direct test before the QA traceability review (RULES_SPECIFICATION.md).
import { describe, expect, it } from 'vitest';
import { apply, legalActions } from '../../src/engine/hand';
import { customizeRules } from '../../src/rules/merge';
import { CLASSIC_NO_JOKER, PINOY_STANDARD } from '../../src/rules/presets';
import { parseKinds } from '../../src/engine/notation';
import { buildHand, tileIn } from '../helpers/handBuilder';

describe('JOKER-06: a secret kang needs four real tiles', () => {
  const hand: [string, string, string, string] = ['777m 5s 123p 456p 789p 11s 23s', '', '', ''];
  it('three naturals and a joker are not a secret by default', () => {
    const s = buildHand({ rules: PINOY_STANDARD, hands: hand, jokerKind: '5s' });
    expect(legalActions(s, PINOY_STANDARD, 0).some((a) => a.type === 'secret')).toBe(false);
  });
  it('the house rule allowInSecretKang allows it', () => {
    const rules = customizeRules(PINOY_STANDARD, { joker: { allowInSecretKang: true } });
    const s = buildHand({ rules, hands: hand, jokerKind: '5s' });
    expect(legalActions(s, rules, 0)).toContainEqual({ type: 'secret', seat: 0, kind: parseKinds('7m')[0] });
  });
});

describe('KANG-04: sagása from a discard (house rule)', () => {
  const rules = customizeRules(CLASSIC_NO_JOKER, { kang: { addFromDiscard: true } });
  const script = () =>
    buildHand({
      rules,
      hands: ['5p 111s 999m', '123m 456m 789m 1s 9s 23s', '', ''],
      melds: { 1: [{ type: 'pung', tiles: '555p', claimedFrom: 3 }] },
      back: '8p',
    });

  it('is not offered under the default rules', () => {
    const base = buildHand({ rules: CLASSIC_NO_JOKER, hands: ['5p 111s 999m', '123m 456m 789m 1s 9s 23s', '', ''], melds: { 1: [{ type: 'pung', tiles: '555p' }] } });
    const s = apply(base, CLASSIC_NO_JOKER, { type: 'discard', seat: 0, tile: tileIn(base, CLASSIC_NO_JOKER, 0, '5p') }).state;
    // no claim window opens: play simply moves on to seat 1's draw, and the pung stays a pung
    expect(s.step).toBe('turn');
    expect(s.turn).toBe(1);
    expect(s.turnSource).toBe('draw');
    expect(s.players[1]!.melds[0]!.type).toBe('pung');
  });

  it('upgrades the exposed pung, pays the sagása and takes a gift', () => {
    let s = script();
    s = apply(s, rules, { type: 'discard', seat: 0, tile: tileIn(s, rules, 0, '5p') }).state;
    expect(legalActions(s, rules, 1).map((a) => a.type)).toEqual(['kang', 'pass']);
    s = apply(s, rules, { type: 'kang', seat: 1 }).state;
    const meld = s.players[1]!.melds[0]!;
    expect([meld.type, meld.tiles.length]).toEqual(['sagasa', 4]);
    expect(s.ledger.filter((p) => p.reason === 'sagasa' && p.to === 1)).toHaveLength(3);
    expect(s.turnSource).toBe('gift');
    expect(s.players[0]!.discards).toHaveLength(0);
  });
});

describe('WIN-04: winning on the last tile is flagged', () => {
  it('self-draw with nothing left to draw', () => {
    const s0 = buildHand({ rules: CLASSIC_NO_JOKER, hands: ['123m 456m 789m 123p 456p 77s', '', '', ''], filler: 0 });
    const s = apply(s0, CLASSIC_NO_JOKER, { type: 'selfDrawWin', seat: 0 }).state;
    expect(s.result?.kind === 'win' && s.result.wins[0]!.lastTile).toBe(true);
  });

  it('a win on the final discard after the wall ran out', () => {
    const s0 = buildHand({ rules: CLASSIC_NO_JOKER, hands: ['7s 111p 999p', '123m 456m 789m 123p 456s 7s', '', ''], filler: 0 });
    let s = apply(s0, CLASSIC_NO_JOKER, { type: 'discard', seat: 0, tile: tileIn(s0, CLASSIC_NO_JOKER, 0, '7s') }).state;
    expect(legalActions(s, CLASSIC_NO_JOKER, 1).map((a) => a.type)).toContain('claimWin');
    s = apply(s, CLASSIC_NO_JOKER, { type: 'claimWin', seat: 1 }).state;
    expect(s.result?.kind === 'win' && s.result.wins[0]!.lastTile).toBe(true);
  });
});

describe('TILE-05: hand sorting', () => {
  it('sorts jokers first, then by kind', async () => {
    const { sortHandTiles } = await import('../../src/ui/table/sortHand');
    const s = buildHand({ rules: PINOY_STANDARD, hands: ['9p 1m 5s 3s 1m', '', '', ''], jokerKind: '5s' });
    const set = (await import('../../src/rules/tileset')).buildTileSet(PINOY_STANDARD);
    const sorted = sortHandTiles(s.players[0]!.concealed, (t) => set.kindOf[t]!, (t) => s.jokerIds.includes(t));
    expect(sorted.map((t) => set.kindOf[t])).toEqual(parseKinds('5s 1m 1m 9p 3s'));
  });
});
