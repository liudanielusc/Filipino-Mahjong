import { describe, expect, it } from 'vitest';
import { apply, legalActions, type WinMethod } from '../../src/engine/hand';
import type { Seat } from '../../src/engine/seating';
import { customizeRules } from '../../src/rules/merge';
import { CLASSIC_NO_JOKER, PINOY_STANDARD } from '../../src/rules/presets';
import type { DeepPartial, RulesConfig } from '../../src/rules/schema';
import { BIG_AMBITIONS, DOLLAR_TABLE } from '../../src/rules/scoringTables';
import { buildFacts } from '../../src/scoring/facts';
import { evaluateWin } from '../../src/scoring/evaluate';
import { payerLines, winPayments } from '../../src/scoring/payments';
import { settleHand } from '../../src/scoring/settle';
import { type HandScript, buildHand, tileIn } from '../helpers/handBuilder';

const R = CLASSIC_NO_JOKER;
const rulesWith = (o: DeepPartial<RulesConfig>, base = R) => customizeRules(base, o);

/**
 * Score `seat` winning on `code`. For a discard win the tile comes from `from`'s hand (put it in
 * hands[from]); for a self-draw it must already be in the winner's hand.
 */
function score(script: HandScript, seat: Seat, code: string, method: WinMethod, from?: Seat) {
  const s = buildHand(script);
  const rules = script.rules;
  const selfDraw = method === 'selfDraw' || method === 'bisaklat';
  const tile = tileIn(s, rules, selfDraw ? seat : from!, code);
  const own = s.players[seat]!.concealed;
  const facts = buildFacts(s, rules, seat, selfDraw ? own : [...own, tile], tile, method, from);
  const sc = evaluateWin(facts, rules);
  return { s, sc, ids: sc.ambitions.map((a) => a.id), payments: winPayments(sc, rules) };
}
const hands = (winner: Seat, hand: string, from?: Seat, tile?: string): [string, string, string, string] => {
  const h: [string, string, string, string] = ['', '', '', ''];
  h[winner] = hand;
  if (from !== undefined) h[from] = tile!;
  return h;
};

describe('worked example (RULES.md §8.1): full flush + all chow, tódas', () => {
  // Seat 1 holds an exposed 678m chow and waits two-sided on 1m/4m; seat 0 discards 1m.
  const script: HandScript = {
    rules: R,
    hands: ['1m 111p 222p 333p 444p 55p 66s', '234m 345m 678m 99m 23m', '777p 888p 999p 123s 456s 7s', '1234p 55p 666p 789p 1234s'],
    melds: { 1: [{ type: 'chow', tiles: '678m', claimedFrom: 0 }] },
    flowers: { 1: '1z' },
  };

  it('H = 1 + ½ + ¼ = 1¾ units; the discarder pays 3½, the others 1¾ each', () => {
    let s = buildHand(script);
    s = apply(s, R, { type: 'discard', seat: 0, tile: tileIn(s, R, 0, '1m') }).state;
    expect(legalActions(s, R, 1).map((a) => a.type)).toContain('claimWin');
    s = apply(s, R, { type: 'claimWin', seat: 1 }).state;
    for (const seat of [2, 3] as Seat[]) if (legalActions(s, R, seat).length) s = apply(s, R, { type: 'pass', seat }).state;
    const { scores, payments } = settleHand(s, R);
    expect(scores[0]!.ambitions.map((a) => a.id)).toEqual(['base', 'fullFlush', 'allChow']);
    expect(scores[0]!.wait).toBe('twoSided');
    expect(scores[0]!.handValue).toBe(7);
    expect(payments.map((p) => [p.from, p.amount])).toEqual([[0, 14], [2, 7], [3, 7]]);
    expect(payments.reduce((n, p) => n + p.amount, 0)).toBe(28);
  });

  it('as búnot every player pays 2 × 1¾', () => {
    const own: HandScript = { ...script, hands: ['111p 222p 333p 444p 55p 66s', '234m 345m 678m 99m 23m 1m', script.hands[2], script.hands[3]], turn: 1 };
    const { payments } = score(own, 1, '1m', 'selfDraw');
    expect(payments.map((p) => p.amount)).toEqual([14, 14, 14]);
  });
});

describe('ambitions', () => {
  const discardWin = (hand: string, tile: string, rules: RulesConfig = R, extra: Partial<HandScript> = {}) =>
    score({ rules, hands: hands(1, hand, 0, tile), flowers: { 1: '1z' }, ...extra }, 1, tile, 'discard', 0);

  it('reads the wait from where the winning tile sits', () => {
    expect(discardWin('13m 456m 789p 123s 456s 99s', '2m').ids).toContain('paningit');
    expect(discardWin('123m 456m 789p 123s 456s 9s', '9s').ids).toContain('single');
    expect(discardWin('123m 456m 789p 123s 44s 99s', '9s').ids).toContain('backToBack');
    expect(discardWin('12m 456m 789p 123s 456s 99s', '3m').sc.wait).toBe('edge');
    expect(discardWin('12m 456m 789p 123s 456s 99s', '3m').ids).not.toContain('edge'); // not in Classic
    expect(discardWin('12m 456m 789p 123s 456s 99s', '3m', rulesWith({ scoring: { table: BIG_AMBITIONS } })).ids).toContain('edge');
    expect(discardWin('23m 456m 789p 123s 456s 99s', '1m').sc.wait).toBe('twoSided');
  });

  it('picks the best-paying reading', () => {
    // 111222333m reads as three pungs or three chows. With Big Ambitions, all pung (+1 unit) beats
    // the chow reading, so the scorer must choose the pungs.
    const big = rulesWith({ scoring: { table: BIG_AMBITIONS } });
    const r = discardWin('111222m 33m 444p 777s 55s', '3m', big);
    expect(r.sc.reading.sets.every((x) => x.type === 'pung')).toBe(true);
    expect(r.ids).toEqual(expect.arrayContaining(['allPung', 'backToBack']));
    expect(r.sc.handValue).toBe(4 + 4 + 1 + 1); // base + all pung + back to back + all up
  });

  it('a joker in hand cancels wait bonuses', () => {
    const rules = PINOY_STANDARD;
    const r = score({ rules, hands: hands(1, '13m 456m 789p 123s 45s 99s 5s', 0, '2m'), jokerKind: '5s', flowers: { 1: '1z' } }, 1, '2m', 'discard', 0);
    expect(r.sc.facts.jokersHeld).toBe(2);
    expect(r.ids).not.toContain('paningit');
    expect(r.sc.jokersUsed.length).toBe(2);
    const keep = rulesWith({ joker: { voidsWaitBonuses: false } }, rules);
    const r2 = score({ rules: keep, hands: hands(1, '13m 456m 789p 123s 45s 99s 5s', 0, '2m'), jokerKind: '5s', flowers: { 1: '1z' } }, 1, '2m', 'discard', 0);
    expect(r2.ids).toContain('paningit');
  });

  it('escalera, flush, siete pares and international', () => {
    expect(discardWin('123456789m 12p 456s 99s', '3p').ids).toContain('escalera');
    const sp = discardWin('11m 33m 55m 77m 99m 22p 44p 66s', '6s');
    expect(sp.ids).toEqual(expect.arrayContaining(['sietePares']));
    expect(sp.ids).not.toContain('international');
    const intl = rulesWith({ scoring: { table: { ambitions: { international: { enabled: true, value: 1 } } } } });
    expect(discardWin('11m 33m 55m 77m 99m 22p 44p 66s', '6s', intl).ids).toContain('international');
    expect(discardWin('11m 22m 33m 55m 66m 77m 99m 88m', '8m').ids).toEqual(expect.arrayContaining(['sietePares', 'fullFlush']));
  });

  it('all pung, all up, all down', () => {
    const ap = discardWin('111m 222p 333s 444m 55p 66s', '6s');
    expect(ap.ids).toEqual(expect.arrayContaining(['allPung', 'allUp']));
    const down = score(
      {
        rules: R,
        hands: hands(1, '9s', 0, '9s'),
        melds: { 1: ['123m', '456m', '789p', '123p', '456s'].map((t) => ({ type: 'chow' as const, tiles: t, claimedFrom: 0 as Seat })) },
        flowers: { 1: '1z' },
      },
      1, '9s', 'discard', 0,
    );
    expect(down.ids).toEqual(expect.arrayContaining(['allDown', 'allChow', 'single']));
    expect(down.ids).not.toContain('allUp');
  });

  it('a secret breaks all up only when the table says so', () => {
    const script = (rules: RulesConfig): HandScript => ({
      rules, hands: hands(1, '456m 789p 123s 456s 9s', 0, '9s'), melds: { 1: [{ type: 'secret', tiles: '1111m' }] }, flowers: { 1: '1z' },
    });
    expect(score(script(R), 1, '9s', 'discard', 0).ids).not.toContain('allUp');
    const lenient = rulesWith({ scoring: { allUpSecretBreaks: false } });
    expect(score(script(lenient), 1, '9s', 'discard', 0).ids).toContain('allUp');
  });

  it('quick win, bisaklat (which replaces it) and no flowers', () => {
    const hand = '123m 456m 789p 123s 456s 9s';
    expect(discardWin(hand, '9s', R, { tableDiscards: 4 }).ids).toContain('quickWin');
    expect(discardWin(hand, '9s', R, { tableDiscards: 5 }).ids).not.toContain('quickWin');
    const bis = score({ rules: R, hands: hands(0, '123m 456m 789p 123s 456s 99s'), tableDiscards: 0, turnSource: 'deal' }, 0, '9s', 'bisaklat');
    expect(bis.ids).toEqual(expect.arrayContaining(['bisaklat', 'noFlowersAtWin']));
    expect(bis.ids).not.toContain('quickWin');
    expect(bis.sc.handValue).toBe(4 + 4 + 1 + 1 + 1 + 1); // base + bisaklat + all chow + all up + single + sin flores
  });

  it('hardest: the other three copies were face up', () => {
    const big = rulesWith({ scoring: { table: BIG_AMBITIONS } });
    const script = (discards: HandScript['discards']): HandScript => ({ rules: big, hands: hands(1, '13m 456m 789p 123s 456s 99s', 0, '2m'), discards, flowers: { 1: '1z' } });
    expect(score(script({ 2: '2m', 3: '22m' }), 1, '2m', 'discard', 0).ids).toContain('hardest');
    expect(score(script({ 2: '2m', 3: '2m' }), 1, '2m', 'discard', 0).ids).not.toContain('hardest');
  });

  it('no-joker bonus when the table pays it', () => {
    const rules = rulesWith({ scoring: { table: { ambitions: { noJoker: { enabled: true, value: 1 } } } } }, PINOY_STANDARD);
    const r = score({ rules, hands: hands(1, '123m 456m 789p 123s 456s 9s', 0, '9s'), jokerKind: '5p', flowers: { 1: '1z' } }, 1, '9s', 'discard', 0);
    expect(r.ids).toContain('noJoker');
  });
});

describe('payments', () => {
  const plain: HandScript = { rules: R, hands: hands(1, '123m 456m 789p 123s 456s 9s', 0, '9s'), flowers: { 1: '1z' }, melds: {} };

  it('tódas vs búnot multipliers', () => {
    const t = score(plain, 1, '9s', 'discard', 0); // base 4 + all chow 1 + all up 1 + single 1 = 7
    expect(t.sc.handValue).toBe(7);
    expect(t.payments.map((p) => [p.from, p.amount])).toEqual([[0, 14], [2, 7], [3, 7]]);
  });

  it('robbing a sagása is paid like a discard by the declarer', () => {
    const r = score({ ...plain, hands: hands(1, '123m 456m 789p 123s 456s 9s', 2, '9s') }, 1, '9s', 'robbedSagasa', 2);
    expect(r.payments.find((p) => p.from === 2)!.amount).toBe(14);
  });

  it('doubles, cap, per-flower and dealer bonuses', () => {
    const doubled = score({ ...plain }, 1, '9s', 'discard', 0);
    expect(payerLines({ ...doubled.sc, facts: { ...doubled.sc.facts, doubles: true } }, R).map((l) => l.amount)).toEqual([28, 14, 14]);

    const capped = rulesWith({ scoring: { cap: 5 } });
    const c = score({ ...plain, rules: capped }, 1, '9s', 'discard', 0);
    expect([c.sc.handValue, c.sc.capped]).toEqual([5, true]);

    const flowers = rulesWith({ scoring: { perFlower: 1 } });
    expect(score({ ...plain, rules: flowers, flowers: { 1: '1z 2z 3f' } }, 1, '9s', 'discard', 0).sc.flowerBonus).toBe(3);

    const dealerRules = rulesWith({ dealer: { bonus: 2, streakBonus: 1 } });
    // máno (seat 0) pays extra when seat 1 wins: (7 + 2 + 1 × streak 2) × 2
    const d = score({ ...plain, rules: dealerRules, dealerStreak: 2 }, 1, '9s', 'discard', 0);
    expect(d.payments.map((p) => [p.from, p.amount])).toEqual([[0, 22], [2, 7], [3, 7]]);
    // a winning máno folds the bonus into H for everyone: 7 + 2 + 1 = 10
    const dw = score({ rules: dealerRules, hands: hands(0, '123m 456m 789p 123s 456s 9s', 1, '9s'), flowers: { 0: '1z' }, dealerStreak: 1 }, 0, '9s', 'discard', 1);
    expect(dw.sc.dealerBonus).toBe(3);
    expect(dw.payments.map((p) => p.amount)).toEqual([20, 10, 10]);
  });

  it('Dollar Table: flat quick-win dollar added after the búnot double', () => {
    const rules = rulesWith({ scoring: { table: DOLLAR_TABLE } });
    const r = score({ rules, hands: hands(1, '123m 456m 789p 123s 456s 99s'), tableDiscards: 2, flowers: { 1: '1z' }, turn: 1 }, 1, '9s', 'selfDraw');
    // base 8 + all up 4 = 12; ×2 = 24; + flat 4 = 28 from each
    expect(r.sc.handValue).toBe(12);
    expect(r.sc.flatValue).toBe(4);
    expect(r.payments.map((p) => p.amount)).toEqual([28, 28, 28]);
  });
});

describe('minimum hand', () => {
  it('a win below the minimum is not offered; a bigger hand is', () => {
    const rules = rulesWith({ scoring: { minHandValue: 8 } }); // the plain hand is worth 7
    const small = buildHand({ rules, hands: ['9s 111p', '123m 456m 789p 123s 456s 9s', '', ''], flowers: { 1: '1z' } });
    const afterSmall = apply(small, rules, { type: 'discard', seat: 0, tile: tileIn(small, rules, 0, '9s') }).state;
    expect(legalActions(afterSmall, rules, 1).map((a) => a.type)).not.toContain('claimWin');
    const flush = buildHand({ rules, hands: ['9m 111p', '123m 456m 789m 123m 456m 9m', '', ''], flowers: { 1: '1z' } });
    const afterFlush = apply(flush, rules, { type: 'discard', seat: 0, tile: tileIn(flush, rules, 0, '9m') }).state;
    expect(legalActions(afterFlush, rules, 1).map((a) => a.type)).toContain('claimWin');
  });

  it('QA-25: the máno bonus does not count toward the minimum', () => {
    // The same 7 q hand, held by the máno with a 4 q bonus and a 2 q streak bonus × 3: worth 17 q to the máno, but
    // the hand itself is below the 8 q minimum. Counting the bonus let a máno on a streak win while nobody else
    // could, so the deal never passed (found by the rule-combination simulation, combo-211).
    const rules = rulesWith({ scoring: { minHandValue: 8 }, dealer: { bonus: 4, streakBonus: 2 } });
    const small = buildHand({ rules, hands: ['9s 111p', '123m 456m 789p 123s 456s 9s', '', ''], flowers: { 1: '1z' }, dealer: 1, dealerStreak: 3, turn: 0 });
    const afterSmall = apply(small, rules, { type: 'discard', seat: 0, tile: tileIn(small, rules, 0, '9s') }).state;
    expect(legalActions(afterSmall, rules, 1).map((a) => a.type)).not.toContain('claimWin');
    // a hand that clears the minimum on its own still wins, and the bonus is still paid
    const flush = buildHand({ rules, hands: ['9m 111p', '123m 456m 789m 123m 456m 9m', '', ''], flowers: { 1: '1z' }, dealer: 1, dealerStreak: 3, turn: 0 });
    const afterFlush = apply(flush, rules, { type: 'discard', seat: 0, tile: tileIn(flush, rules, 0, '9m') }).state;
    expect(legalActions(afterFlush, rules, 1).map((a) => a.type)).toContain('claimWin');
  });
});
