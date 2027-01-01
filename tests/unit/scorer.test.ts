// Scoring a real game. The main check: whole games played in the app, typed in hand by hand the way a person would at a
// table, come out to the same payments, balances and máno as the app's own record.
import { describe, expect, it } from 'vitest';
import { createMatch, applyMatchAction, type MatchState } from '../../src/engine/match';
import { ctxFor, kindOf } from '../../src/engine/hand/input';
import { createRng } from '../../src/engine/rng';
import { SEATS, type Seat } from '../../src/engine/seating';
import { memoryStore, STORAGE_KEYS } from '../../src/persistence/storage';
import { customizeRules } from '../../src/rules/merge';
import { CLASSIC_NO_JOKER, PINOY_STANDARD, VISAYAN } from '../../src/rules/presets';
import type { InstantId, RulesConfig } from '../../src/rules/schema';
import { addInstant, type InstantEntry, loadGame, newGame, record, saveGame, settleUp, stateOf, type TableGame, undo } from '../../src/scorer/game';
import { canHold, canOpen, missing, scoreEntry, type OpenType, type WinEntry } from '../../src/scorer/win';
import { playHandAI, type Levels } from '../helpers/aiPlay';

const LEVELS: Levels = ['medium', 'easy', 'medium', 'easy'];
const NAMES = ['Ana', 'Ben', 'Cora', 'Dado'];
const AT = { dealer: 0 as Seat, dealerStreak: 0, doubles: false };
const entry = (p: Partial<WinEntry> = {}): WinEntry => ({ seat: 1, method: 'selfDraw', open: [], hand: [], winning: null, flipped: null, flowers: 2, early: false, lastCopy: false, ...p });
/** '123m 55p' → kinds */
const k = (s: string) => s.split(' ').flatMap((w) => [...w.slice(0, -1)].map((d) => 'mpsz'.indexOf(w.at(-1)!) * 9 + Number(d) - 1));
const NJ = CLASSIC_NO_JOKER;

/** What a player at the table would type in for the hand that just ended. */
function transcribe(m: MatchState): { wins: { tiles: WinEntry }[]; instants: InstantEntry[]; doubles: boolean } {
  const ctx = ctxFor(m.rules), h = m.hand, summary = m.history.at(-1)!;
  const kinds = (ids: readonly number[]) => ids.map((t) => kindOf(ctx, t));
  const faceUp = (kind: number, except: number) => {
    const ids = h.players.flatMap((p) => [...p.discards, ...p.melds.filter((x) => x.type !== 'secret').flatMap((x) => x.tiles)]);
    if (h.joker.indicator !== undefined) ids.push(h.joker.indicator);
    return ids.filter((t) => t !== except && kindOf(ctx, t) === kind).length;
  };
  const wins = h.result!.kind === 'draw' ? [] : h.result!.wins.map((w) => {
    const p = h.players[w.seat]!;
    const held = p.concealed.includes(w.winningTile) || p.melds.some((x) => x.tiles.includes(w.winningTile));
    return { tiles: entry({
      seat: w.seat, method: w.method, ...(w.from !== undefined ? { from: w.from } : {}),
      open: p.melds.map((x) => ({ type: x.type as OpenType, kind: Math.min(...kinds(x.tiles)) })),
      hand: kinds(held ? p.concealed : [...p.concealed, w.winningTile]), winning: kindOf(ctx, w.winningTile), flipped: h.joker.kind ?? null,
      flowers: p.flowers.length, early: h.tableDiscards <= m.rules.scoring.quickWin.maxTableDiscards, lastCopy: faceUp(kindOf(ctx, w.winningTile), w.winningTile) >= 3,
    }) };
  });
  // One line per payout, however many players paid it: three payers, or the discarder alone.
  const instants: InstantEntry[] = [], ledger = summary.payments.filter((p) => p.reason !== 'win' && p.reason !== 'jaiAlai');
  for (let i = 0; i < ledger.length; ) {
    const p = ledger[i]!, alone = p.reason === 'kang' && m.rules.kang.claimedPaidBy === 'discarder';
    instants.push({ reason: p.reason as InstantId, to: p.to, ...(alone ? { from: p.from } : {}) });
    i += alone ? 1 : 3;
  }
  return { wins, instants, doubles: h.doubles };
}

describe.each<[string, RulesConfig, string[]]>([
  ['Pinoy Standard', PINOY_STANDARD, ['a', 'b', 'c']],
  ['no joker, with jai alai, a máno bonus and a cap', customizeRules(NJ, { jaiAlai: { sidePot: true }, dealer: { bonus: 2, streakBonus: 1 }, scoring: { cap: 12 } }), ['d', 'e']],
  ['Visayan, all four jokers, doubles and flowers paid', customizeRules(VISAYAN, { joker: { liveCopies: 4 }, scoring: { doublesRule: true, perFlower: 1 }, kang: { claimedPaidBy: 'discarder' } }), ['f', 'g']],
])('whole games typed in hand by hand: %s', (_name, rules, seeds) => {
  it.each(seeds)('game %s ends with the same money, máno and round', (seed) => {
    let m = createMatch(customizeRules(rules, { match: { length: 'hands', hands: 10 } }), seed);
    const rng = createRng(`play-${seed}`);
    let g: TableGame = newGame(NAMES, m.rules, m.progress.dealer);
    let wins = 0;
    while (m.phase !== 'matchOver') {
      m = playHandAI(m, LEVELS, rng);
      const t = transcribe(m);
      wins += t.wins.length;
      g = record({ ...g, pending: t.instants }, t.wins, t.doubles);
      const mine = stateOf(g).hands.at(-1)!;
      const theirs = m.history.at(-1)!;
      expect(mine.scores.map((s) => [s.handValue, s.flatValue, s.ambitions.map((a) => a.id)])).toEqual(theirs.scores.map((s) => [s.handValue, s.flatValue, s.ambitions.map((a) => a.id)]));
      m = applyMatchAction(m, { type: 'nextHand' }).match;
      if (m.phase === 'matchOver') expect(stateOf(g).balances).toEqual(m.balances);
      else expect(stateOf(g).progress).toMatchObject({ dealer: m.progress.dealer, dealerStreak: m.progress.dealerStreak, prevailingWind: m.progress.prevailingWind, jaiAlai: m.progress.jaiAlai });
    }
    expect(wins).toBeGreaterThan(2);
    expect(stateOf(g).balances.reduce((a, b) => a + b, 0)).toBe(0);
  }, 60_000);
});

describe('one hand, typed in', () => {
  const hand = k('123m 456m 789m 111p 23s 1s 55s'); // 17 tiles, won on the 1 of bamboo
  it('finds the best way to count it', () => {
    const r = scoreEntry(entry({ hand, winning: k('1s')[0]! }), NJ, AT);
    expect(r.ok && r.score.ambitions.map((a) => a.id)).toEqual(['base', 'escalera', 'allUp']);
  });
  it('asks for what is missing, in words', () => {
    expect(missing(entry({ method: 'discard' }), NJ, AT)).toMatch(/whose tile/);
    expect(missing(entry({ method: 'discard', from: 1 }), NJ, AT)).toMatch(/own discard/);
    expect(missing(entry(), PINOY_STANDARD, AT)).toMatch(/flipped/);
    expect(missing(entry({ hand: hand.slice(1) }), NJ, AT)).toBe('1 more tile to enter.');
    expect(missing(entry({ hand, open: [{ type: 'pung', kind: 20 }] }), NJ, AT)).toBe('3 tiles too many.');
    expect(missing(entry({ hand }), NJ, AT)).toBe('Tap the winning tile.');
    expect(missing(entry({ hand, winning: 0, method: 'bisaklat' }), NJ, AT)).toMatch(/máno/);
    const r = scoreEntry(entry({ hand: k('1357m 1357p 1357s 99m 99p 9s'), winning: 0 }), NJ, AT);
    expect(r.ok ? 'scored' : r.reason).toMatch(/do not make a winning hand/);
  });
  it('treats the flipped tile in the hand as a joker', () => {
    const withJoker = k('123m 456m 789m 111p 23s 9s 55s'); // 9s flipped: stands for the 1 or 4 of bamboo
    const e = entry({ hand: withJoker, winning: 0 });
    expect(scoreEntry({ ...e, flipped: 26 }, PINOY_STANDARD, AT).ok).toBe(true);
    expect(scoreEntry({ ...e, flipped: 10 }, PINOY_STANDARD, AT).ok).toBe(false);
  });
  it('never lets a fifth copy in, and counts the flipped tile on the table as one', () => {
    const e = entry({ hand: [3, 3, 3] });
    expect(canHold(e, 3, NJ)).toBe(true);
    expect(canHold({ ...e, hand: [3, 3, 3, 3] }, 3, NJ)).toBe(false);
    expect(canHold({ ...e, flipped: 3 }, 3, PINOY_STANDARD)).toBe(false);
    expect(canOpen(e, { type: 'kang', kind: 3 }, NJ)).toBe(false);
    expect(canOpen(e, { type: 'chow', kind: 7 }, NJ)).toBe(false); // 8-9-10 is no chow
    expect(canOpen(e, { type: 'chow', kind: 6 }, NJ)).toBe(true);
  });
  it('holds a hand to the table’s minimum', () => {
    const r = scoreEntry(entry({ hand, winning: k('1s')[0]! }), customizeRules(NJ, { scoring: { minHandValue: 40 } }), AT);
    expect(r.ok ? 'scored' : r.reason).toMatch(/minimum/);
  });
});

describe('the score of the evening', () => {
  const agreed = (seat: Seat, value: number, from?: Seat) => ({ agreed: { seat, method: from === undefined ? ('selfDraw' as const) : ('discard' as const), value, ...(from !== undefined ? { from } : {}) } });
  const start = () => newGame(['Ana', '', 'Cora', 'Dado'], NJ, 2);
  it('takes a value the table agreed: the discarder pays double, and a self-draw is double from everyone', () => {
    const g = record(record(start(), [agreed(0, 4, 1)]), [agreed(3, 6)]);
    const s = stateOf(g);
    expect(s.hands[0]!.net).toEqual([16, -8, -4, -4]);
    expect(s.hands[1]!.net).toEqual([-12, -12, -12, 36]);
    expect(s.balances).toEqual([4, -20, -16, 32]);
    expect(g.names[1]).toBe('Player 2');
  });
  it('moves the máno as the rules say: kept on a win or a draw, passed on otherwise', () => {
    let g = start();
    expect(stateOf(g).progress.dealer).toBe(2);
    g = record(g, [agreed(2, 4)]);
    g = record(g, []);
    expect(stateOf(g).progress).toMatchObject({ dealer: 2, dealerStreak: 2 });
    g = record(g, [agreed(0, 4)]);
    expect(stateOf(g).progress).toMatchObject({ dealer: 3, dealerStreak: 0 });
  });
  it('pays for a kang at once, keeps it when the hand ends, and takes things back one at a time', () => {
    let g = addInstant(start(), { reason: 'secret', to: 1 });
    expect(stateOf(g).balances).toEqual([-2, 6, -2, -2]);
    g = record(g, [agreed(0, 4)]);
    expect(stateOf(g).balances).toEqual([22, -2, -10, -10]);
    g = undo(g);
    expect(g).toMatchObject({ hands: [], pending: [{ reason: 'secret', to: 1 }] });
    g = undo(g);
    expect(stateOf(g).balances).toEqual([0, 0, 0, 0]);
    expect(undo(g)).toBe(g);
  });
  it('never ends by itself', () => {
    let g = newGame(NAMES, customizeRules(PINOY_STANDARD, { match: { length: 'east' } }), 0);
    for (let i = 0; i < 40; i++) g = record(g, [agreed(((i + 1) % 4) as Seat, 4)]);
    expect(stateOf(g).progress.finished).toBe(false);
  });
  it('refuses a hand that does not count and leaves the score as it was', () => {
    const g = start();
    expect(() => record(g, [{ tiles: entry() }])).toThrow();
    expect(g.hands).toHaveLength(0);
  });
  it('settles up in at most three payments that bring everyone to zero', () => {
    for (const b of [[4, -20, -16, 32], [0, 0, 0, 0], [30, -10, -10, -10], [5, 7, -12, 0]]) {
      const left = [...b], pays = settleUp(b);
      pays.forEach((p) => { left[p.from]! += p.amount; left[p.to]! -= p.amount; });
      expect(left.every((x) => x === 0)).toBe(true);
      expect(pays.length).toBeLessThanOrEqual(3);
    }
  });
  it('is kept on the device, and a damaged save is ignored', () => {
    const store = memoryStore();
    const g = record(addInstant(start(), { reason: 'kang', to: 0 }), [agreed(1, 5, 0)]);
    saveGame(store, g);
    expect(loadGame(store)).toEqual(g);
    for (const bad of ['{', 'null', JSON.stringify({ ...g, names: ['a'] }), JSON.stringify({ ...g, hands: [{ instants: [], doubles: false, wins: [{ tiles: entry() }] }] }), JSON.stringify({ ...g, rules: { ...g.rules, schemaVersion: 99 } })]) {
      store.set(STORAGE_KEYS.table, bad);
      expect(loadGame(store)).toBeNull();
    }
    saveGame(store, null);
    expect(store.get(STORAGE_KEYS.table)).toBeNull();
    expect(SEATS).toHaveLength(4);
  });
});
