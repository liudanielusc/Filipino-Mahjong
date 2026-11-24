// Scenario tests for the hand state machine. Hands are written in tile notation; see
// tests/helpers/handBuilder.ts. Unless a test says otherwise, seat 0 is the máno and is to play.

import { describe, expect, it } from 'vitest';
import { type Action, type HandState, IllegalActionError, apply, effectiveSize, legalActions } from '../../src/engine/hand';
import { customizeRules } from '../../src/rules/merge';
import { CLASSIC_NO_JOKER, PINOY_STANDARD, VISAYAN } from '../../src/rules/presets';
import type { RulesConfig } from '../../src/rules/schema';
import { buildTileSet } from '../../src/rules/tileset';
import { parseKinds } from '../../src/engine/notation';
import { liveTiles } from '../../src/engine/wall';
import { type MeldScript, buildHand, tileIn } from '../helpers/handBuilder';
import type { Seat } from '../../src/engine/seating';

const act = (s: HandState, rules: RulesConfig, a: Action) => apply(s, rules, a).state;
const types = (s: HandState, rules: RulesConfig, seat: Seat) => legalActions(s, rules, seat).map((a) => a.type);
const kinds = (rules: RulesConfig, ids: number[]) => ids.map((t) => buildTileSet(rules).kindOf[t]);
const discard = (s: HandState, rules: RulesConfig, seat: Seat, code: string) => act(s, rules, { type: 'discard', seat, tile: tileIn(s, rules, seat, code) });
const balance = (s: HandState) => {
  const b = [0, 0, 0, 0];
  s.ledger.forEach((p) => {
    b[p.from]! -= p.amount;
    b[p.to]! += p.amount;
  });
  return b;
};

// --- Scenario A: seat 1 can chow 5p (4p6p), seat 2 can pung it.
const A: [string, string, string, string] = [
  '123m 456m 789m 11s 234s 5p 99p',
  '46p 567s 789s 111m 222m 3m 9s',
  '55p 678m 678p 345s 9s 9m 123p',
  '1122334455667788s',
];

describe('claims on a discard', () => {
  const R = CLASSIC_NO_JOKER;

  it('offers chow only to the next player, pung to anyone with a pair', () => {
    const s = discard(buildHand({ rules: R, hands: A }), R, 0, '5p');
    expect(s.step).toBe('claims');
    expect(types(s, R, 1)).toEqual(['chow', 'pass']);
    expect(types(s, R, 2)).toEqual(['pung', 'pass']);
    expect(types(s, R, 3)).toEqual([]);
    expect(types(s, R, 0)).toEqual([]);
  });

  it('pung beats chow, and the skipped player loses their turn', () => {
    let s = discard(buildHand({ rules: R, hands: A }), R, 0, '5p');
    const chow = legalActions(s, R, 1)[0]!;
    s = act(s, R, chow);
    expect(s.step).toBe('claims'); // still waiting for seat 2
    s = act(s, R, { type: 'pung', seat: 2 });
    expect(s.step).toBe('turn');
    expect(s.turn).toBe(2);
    expect(s.turnSource).toBe('claim');
    expect(s.players[2]!.melds[0]!.type).toBe('pung');
    expect(s.players[2]!.melds[0]!.claimedFrom).toBe(0);
    expect(s.players[0]!.discards).toHaveLength(0);
    expect(s.players[1]!.melds).toHaveLength(0);
    expect(effectiveSize(s.players[2]!)).toBe(17);
    // after claiming, only a discard is allowed (no búnot, no secret)
    expect(new Set(types(s, R, 2))).toEqual(new Set(['discard']));
  });

  it('the chow goes through when the pung is passed', () => {
    let s = discard(buildHand({ rules: R, hands: A }), R, 0, '5p');
    s = act(s, R, { type: 'pass', seat: 2 });
    s = act(s, R, legalActions(s, R, 1)[0]!);
    expect(s.turn).toBe(1);
    expect(kinds(R, s.players[1]!.melds[0]!.tiles)).toEqual(parseKinds('456p'));
  });

  it('when everyone passes, the next player draws from the draw wall', () => {
    let s = discard(buildHand({ rules: R, hands: A, front: '9s' }), R, 0, '5p');
    s = act(s, R, { type: 'pass', seat: 1 });
    s = act(s, R, { type: 'pass', seat: 2 });
    expect(s.turn).toBe(1);
    expect(s.turnSource).toBe('draw');
    expect(kinds(R, [s.drawnTile!])).toEqual(parseKinds('9s'));
    expect(s.players[0]!.discards).toHaveLength(1);
  });

  it('rejects illegal actions', () => {
    const s0 = buildHand({ rules: R, hands: A });
    expect(() => act(s0, R, { type: 'discard', seat: 1, tile: s0.players[1]!.concealed[0]! })).toThrow(IllegalActionError);
    expect(() => act(s0, R, { type: 'discard', seat: 0, tile: s0.players[1]!.concealed[0]! })).toThrow(IllegalActionError);
    const s = discard(s0, R, 0, '5p');
    expect(() => act(s, R, { type: 'pung', seat: 3 })).toThrow(IllegalActionError);
    expect(() => act(s, R, { type: 'claimWin', seat: 2 })).toThrow(IllegalActionError);
    expect(() => act(s, R, { type: 'pass', seat: 3 })).toThrow(IllegalActionError);
  });
});

// --- Scenario B: seats 2 and 3 are both ready on 5p.
const B: [string, string, string, string] = [
  '5p 11s 55s 99m 88m 44m 123p 789p',
  '22m 33m 66m 77m 22s 33s 44s 66s',
  '123p 789p 234s 678s 567m 5p', // waits on 5p (eye)
  '123m 456m 789m 123s 46p 99s', // waits on 5p (closed chow)
];

describe('winning on a discard', () => {
  const R = CLASSIC_NO_JOKER;

  it('the nearest winner in turn order takes it (head bump)', () => {
    let s = discard(buildHand({ rules: R, hands: B }), R, 0, '5p');
    expect(types(s, R, 2)).toEqual(['claimWin', 'pass']);
    expect(types(s, R, 3)).toEqual(['claimWin', 'pass']);
    s = act(s, R, { type: 'claimWin', seat: 3 });
    s = act(s, R, { type: 'claimWin', seat: 2 });
    expect(s.step).toBe('ended');
    if (s.result?.kind !== 'win') throw new Error('expected a win');
    expect(s.result.wins.map((w) => [w.seat, w.method, w.from])).toEqual([[2, 'discard', 0]]);
    expect(s.result.wins[0]!.readings.length).toBeGreaterThan(0);
    expect(effectiveSize(s.players[2]!)).toBe(17);
    expect(s.players[0]!.discards).toHaveLength(0);
  });

  it('the farther player wins if the nearer one passes', () => {
    let s = discard(buildHand({ rules: R, hands: B }), R, 0, '5p');
    s = act(s, R, { type: 'pass', seat: 2 });
    s = act(s, R, { type: 'claimWin', seat: 3 });
    expect(s.result?.kind === 'win' && s.result.wins[0]!.seat).toBe(3);
  });

  it('multipleWin "all" lets both win', () => {
    const all = customizeRules(R, { claims: { multipleWin: 'all' } });
    let s = discard(buildHand({ rules: all, hands: B }), all, 0, '5p');
    s = act(s, all, { type: 'claimWin', seat: 2 });
    s = act(s, all, { type: 'claimWin', seat: 3 });
    expect(s.result?.kind === 'win' && s.result.wins.map((w) => w.seat)).toEqual([2, 3]);
  });
});

// --- Scenarios C–F: kangs. Seats 1–3 share quiet hands; seat 2 is ready on 7m.
const QUIET: [string, string, string] = [
  '1m 3m 5m 8m 1s 3s 5s 7s 9s 2p 4p 6p 8p 1p 6m 4m',
  '56m 234m 99m 123s 456s 789s',
  '2s 4s 6s 8s 3p 5p 7p 9p 1m 2m 8m 9s 6m 3m 5s 1s',
];

describe('kang, secret and sagása', () => {
  const R = CLASSIC_NO_JOKER;

  it('kang from a discard: gift from the flower wall and ¼ from each player', () => {
    const hands: [string, string, string, string] = [A[0], '555p 567s 789s 111m 222m 3m', '11p 678m 678p 345s 9s 9m 234p', A[3]];
    let s = discard(buildHand({ rules: R, hands, back: '9m' }), R, 0, '5p');
    expect(types(s, R, 1)).toEqual(['kang', 'pung', 'pass']);
    s = act(s, R, { type: 'kang', seat: 1 });
    const p = s.players[1]!;
    expect(p.melds[0]!.type).toBe('kang');
    expect(p.melds[0]!.tiles).toHaveLength(4);
    expect(s.turnSource).toBe('gift');
    expect(kinds(R, [s.drawnTile!])).toEqual(parseKinds('9m'));
    expect(effectiveSize(p)).toBe(17);
    expect(balance(s)).toEqual([-1, 3, -1, -1]);
  });

  it('a claimed kang can be paid by the discarder alone', () => {
    const rules = customizeRules(R, { kang: { claimedPaidBy: 'discarder' } });
    const hands: [string, string, string, string] = [A[0], '555p 567s 789s 111m 222m 3m', '11p 678m 678p 345s 9s 9m 234p', A[3]];
    let s = discard(buildHand({ rules, hands, back: '9m' }), rules, 0, '5p');
    s = act(s, rules, { type: 'kang', seat: 1 });
    expect(balance(s)).toEqual([-1, 1, 0, 0]);
  });

  it('no kang when the wall has no gift left', () => {
    const hands: [string, string, string, string] = [A[0], '555p 567s 789s 111m 222m 3m', '11p 678m 678p 345s 9s 9m 234p', A[3]];
    const s = discard(buildHand({ rules: R, hands, filler: 0 }), R, 0, '5p');
    expect(types(s, R, 1)).toEqual(['pung', 'pass']);
  });

  it('secret: four drawn tiles, ½ from each player, then a gift', () => {
    let s = buildHand({ rules: R, hands: ['7777m 123p 456p 789p 11p 23p', ...QUIET], back: '9s' });
    expect(legalActions(s, R, 0)).toContainEqual({ type: 'secret', seat: 0, kind: parseKinds('7m')[0] });
    s = act(s, R, { type: 'secret', seat: 0, kind: parseKinds('7m')[0]! });
    expect(s.players[0]!.melds[0]!.type).toBe('secret');
    expect(balance(s)).toEqual([6, -2, -2, -2]);
    expect(s.turnSource).toBe('gift');
    expect(effectiveSize(s.players[0]!)).toBe(17);
  });

  it('sagása: the drawn 4th tile joins the exposed pung', () => {
    const rules = customizeRules(R, { kang: { robAdded: false } });
    let s = buildHand({ rules, hands: ['123p 456p 789p 11p 23p 7m', ...QUIET], melds: { 0: [{ type: 'pung', tiles: '777m', claimedFrom: 2 }] }, back: '9s' });
    expect(legalActions(s, rules, 0)).toContainEqual({ type: 'sagasa', seat: 0, meldIndex: 0 });
    s = act(s, rules, { type: 'sagasa', seat: 0, meldIndex: 0 });
    expect(s.players[0]!.melds[0]!.type).toBe('sagasa');
    expect(s.players[0]!.melds[0]!.tiles).toHaveLength(4);
    expect(balance(s)).toEqual([6, -2, -2, -2]);
    expect(effectiveSize(s.players[0]!)).toBe(17);
  });

  it('sagása is not offered after claiming, or for a tile that was not just drawn', () => {
    const s = buildHand({ rules: R, hands: ['7m 123p 456p 789p 11p 23p', ...QUIET], melds: { 0: [{ type: 'pung', tiles: '777m' }] }, turnSource: 'claim' });
    expect(types(s, R, 0)).not.toContain('sagasa');
  });

  it('robbing the sagása: a ready player wins on the added tile and no sagása is paid', () => {
    let s = buildHand({ rules: R, hands: ['123p 456p 789p 11p 23p 7m', ...QUIET], melds: { 0: [{ type: 'pung', tiles: '777m' }] }, back: '9s' });
    s = act(s, R, { type: 'sagasa', seat: 0, meldIndex: 0 });
    expect(s.step).toBe('claims');
    expect(s.claim!.kind).toBe('rob');
    expect(types(s, R, 2)).toEqual(['claimWin', 'pass']);
    s = act(s, R, { type: 'claimWin', seat: 2 });
    expect(s.result?.kind === 'win' && [s.result.wins[0]!.method, s.result.wins[0]!.from]).toEqual(['robbedSagasa', 0]);
    expect(s.ledger).toHaveLength(0);
    expect(s.players[0]!.melds[0]!.type).toBe('pung');
  });

  it('passing on the rob completes the sagása', () => {
    let s = buildHand({ rules: R, hands: ['123p 456p 789p 11p 23p 7m', ...QUIET], melds: { 0: [{ type: 'pung', tiles: '777m' }] }, back: '9s' });
    s = act(s, R, { type: 'sagasa', seat: 0, meldIndex: 0 });
    s = act(s, R, { type: 'pass', seat: 2 });
    expect(s.players[0]!.melds[0]!.type).toBe('sagasa');
    expect(s.turn).toBe(0);
    expect(s.turnSource).toBe('gift');
  });
});

// --- Scenario G: jokers (5s is the joker kind).
const G: [string, string, string, string] = [
  '5s 123m 456m 789m 11p 234p 89p',
  '9p 5s 1s 3s 7s 9s 2s 4s 6s 8s 1m 3m 5m 7m 9m 6p',
  '123s 789s 345p 666m 22m 7p 5s', // 7p + joker: wins on 9p (7-J-9)
  '1p 5p 6p 8p 2s 4s 6s 8s 1m 3m 5m 9m 4m 8m 7m 3s',
];

describe('jokers in play', () => {
  const R = PINOY_STANDARD;

  it('a joker cannot be discarded', () => {
    const s = buildHand({ rules: R, hands: G, jokerKind: '5s' });
    const joker = tileIn(s, R, 0, '5s');
    expect(legalActions(s, R, 0).some((a) => a.type === 'discard' && a.tile === joker)).toBe(false);
    expect(() => act(s, R, { type: 'discard', seat: 0, tile: joker })).toThrow(IllegalActionError);
  });

  it('a hand of nothing but jokers must discard one, and that joker is dead', () => {
    const s0 = buildHand({
      rules: R,
      hands: ['5s 5s', '', '', ''],
      melds: { 0: [...['123m', '456m', '789m', '234p'].map((t): MeldScript => ({ type: 'chow', tiles: t })), { type: 'pung', tiles: '111p' }] },
      jokerKind: '5s',
      turnSource: 'claim',
    });
    const legal = legalActions(s0, R, 0);
    expect(legal.map((a) => a.type)).toEqual(['discard', 'discard']);
    const s = act(s0, R, legal[0]!);
    expect(s.step).toBe('turn'); // nobody may claim it
    expect(s.turn).toBe(1);
  });

  it('a joker may be discarded (dead) when the table allows it', () => {
    const rules = customizeRules(R, { joker: { discard: 'allowedDead' } });
    const s0 = buildHand({ rules, hands: G, jokerKind: '5s' });
    const s = act(s0, rules, { type: 'discard', seat: 0, tile: tileIn(s0, rules, 0, '5s') });
    expect(s.step).toBe('turn'); // nobody may claim a dead joker
    expect(s.turn).toBe(1);
  });

  it('jokers cannot help claim a pung, but they complete a win on a discard', () => {
    const s = discard(buildHand({ rules: R, hands: G, jokerKind: '5s' }), R, 0, '9p');
    expect(types(s, R, 1)).toEqual([]); // one natural 9p + a joker is not a pair
    expect(types(s, R, 2)).toEqual(['claimWin', 'pass']);
    const won = act(s, R, { type: 'claimWin', seat: 2 });
    if (won.result?.kind !== 'win') throw new Error('expected a win');
    expect(won.result.wins[0]!.readings.some((r) => r.sets.some((x) => x.jokers.some(Boolean)))).toBe(true);
  });

  it('house rule: jokers allowed in claims', () => {
    const rules = customizeRules(R, { joker: { allowInClaims: true } });
    const s = discard(buildHand({ rules, hands: G, jokerKind: '5s' }), rules, 0, '9p');
    expect(types(s, rules, 1)).toEqual(['pung', 'pass']);
  });

  it('house rule: no jokers when winning on a discard', () => {
    const rules = customizeRules(R, { joker: { allowInDiscardWin: false } });
    const s = discard(buildHand({ rules, hands: G, jokerKind: '5s' }), rules, 0, '9p');
    expect(types(s, rules, 2)).toEqual([]);
  });
});

// --- Scenario H: seat 0 holds a complete hand.
const H: [string, string, string, string] = ['123m 456m 789m 123p 456p 77s', G[1], G[2], G[3]];

describe('self-draw, bisaklat, exhaustion and flowers', () => {
  const R = CLASSIC_NO_JOKER;

  it('búnot on a drawn tile', () => {
    const s0 = buildHand({ rules: R, hands: H });
    expect(types(s0, R, 0)[0]).toBe('selfDrawWin');
    const s = act(s0, R, { type: 'selfDrawWin', seat: 0 });
    expect(s.result?.kind === 'win' && s.result.wins[0]!.method).toBe('selfDraw');
  });

  it('no búnot after a claim', () => {
    expect(types(buildHand({ rules: R, hands: H, turnSource: 'claim' }), R, 0)).not.toContain('selfDrawWin');
  });

  it('the máno winning on the deal is bisaklat', () => {
    const s = act(buildHand({ rules: R, hands: H, turnSource: 'deal' }), R, { type: 'selfDrawWin', seat: 0 });
    expect(s.result?.kind === 'win' && s.result.wins[0]!.method).toBe('bisaklat');
  });

  it('a gift-tile win is flagged', () => {
    const s = act(buildHand({ rules: R, hands: H, turnSource: 'gift' }), R, { type: 'selfDrawWin', seat: 0 });
    expect(s.result?.kind === 'win' && s.result.wins[0]!.onGift).toBe(true);
  });

  it('the hand is a draw when the wall runs out', () => {
    const s = discard(buildHand({ rules: R, hands: H, filler: 0 }), R, 0, '1m');
    expect(s.step).toBe('ended');
    expect(s.result).toEqual({ kind: 'draw', reason: 'wallExhausted' });
  });

  it('a flower drawn in play is exposed and replaced from the flower wall', () => {
    const s = discard(buildHand({ rules: R, hands: H, front: '1z', back: '9s' }), R, 0, '1m');
    const p = s.players[1]!;
    expect(kinds(R, p.flowers)).toEqual(parseKinds('1z'));
    expect(p.everHadFlower).toBe(true);
    expect(kinds(R, [s.drawnTile!])).toEqual(parseKinds('9s'));
    expect(p.concealed).toContain(s.drawnTile);
    expect(liveTiles(s.wall)).not.toContain(s.drawnTile);
  });
});

describe('Visayan Beauty', () => {
  const R = VISAYAN;
  const hands: [string, string, string, string] = ['567z 123m 456m 789m 11p 234p', G[1], G[2], G[3]];

  it('can be declared on the first turn for an instant ½ from each player, without a gift', () => {
    let s = buildHand({ rules: R, hands, turnsTaken: 0 });
    expect(types(s, R, 0)).toContain('beauty');
    s = act(s, R, { type: 'beauty', seat: 0 });
    expect(s.players[0]!.melds[0]!.type).toBe('beauty');
    expect(balance(s)).toEqual([6, -2, -2, -2]);
    expect(s.turn).toBe(0);
    expect(s.players[0]!.concealed).toHaveLength(14);
  });

  it('cannot be declared after the first go-around', () => {
    expect(types(buildHand({ rules: R, hands, turnsTaken: 1 }), R, 0)).not.toContain('beauty');
  });
});
