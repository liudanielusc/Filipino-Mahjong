import { describe, expect, it } from 'vitest';
import { advance, describeProgress, handInRound, initialProgress, type HandOutcome, type MatchProgress } from '../../src/engine/progression';
import { customizeRules } from '../../src/rules/merge';
import { PINOY_STANDARD } from '../../src/rules/presets';
import type { RulesConfig } from '../../src/rules/schema';
import type { Seat } from '../../src/engine/seating';

const win = (winner: Seat, selfDraw = false, ambitions = 0): HandOutcome => ({ kind: 'win', winners: [winner], selfDraw, ambitionCounts: [ambitions] });
const DRAW: HandOutcome = { kind: 'draw' };
const rulesWith = (o: Parameters<typeof customizeRules>[1]): RulesConfig => customizeRules(PINOY_STANDARD, o);

/** Play outcomes chosen by a function of the current state until the match ends (or a cap). */
function playUntilDone(rules: RulesConfig, dealer: Seat, pick: (p: MatchProgress) => HandOutcome, cap = 200): MatchProgress[] {
  const states = [initialProgress(dealer)];
  while (!states.at(-1)!.finished && states.length < cap) states.push(advance(states.at(-1)!, pick(states.at(-1)!), rules).next);
  return states;
}
const nonDealerWin = (p: MatchProgress) => win(((p.dealer + 1) % 4) as Seat);

describe('dealer rotation and streaks', () => {
  it('a non-máno win passes the deal to the right', () => {
    const r = advance(initialProgress(0), win(2), PINOY_STANDARD);
    expect(r.dealerRetained).toBe(false);
    expect(r.next.dealer).toBe(1);
    expect(r.next.rotation).toBe(1);
    expect(r.next.dealerStreak).toBe(0);
  });

  it('a máno win keeps the deal and grows the streak; the next loss resets it', () => {
    let p = initialProgress(3);
    p = advance(p, win(3), PINOY_STANDARD).next;
    p = advance(p, win(3, true), PINOY_STANDARD).next;
    expect([p.dealer, p.dealerStreak, p.rotation, p.handNumber]).toEqual([3, 2, 0, 3]);
    p = advance(p, win(1), PINOY_STANDARD).next;
    expect([p.dealer, p.dealerStreak, p.rotation]).toEqual([0, 0, 1]);
  });

  it('a draw keeps the deal by default and passes it when configured', () => {
    expect(advance(initialProgress(0), DRAW, PINOY_STANDARD).next).toMatchObject({ dealer: 0, dealerStreak: 1, rotation: 0 });
    const passOnDraw = rulesWith({ dealer: { retainOnDraw: false } });
    expect(advance(initialProgress(0), DRAW, passOnDraw).next).toMatchObject({ dealer: 1, rotation: 1 });
  });

  it('retainOnWin = false passes the deal even after a máno win', () => {
    expect(advance(initialProgress(0), win(0), rulesWith({ dealer: { retainOnWin: false } })).next.dealer).toBe(1);
  });

  it('"winner deals next" hands the deal to the winner', () => {
    const rules = rulesWith({ dealer: { rotation: 'winnerDeals' }, match: { length: 'hands', hands: 10 } });
    const r = advance(initialProgress(0), win(2), rules);
    expect(r.next.dealer).toBe(2);
    expect(advance(r.next, win(2), rules).dealerRetained).toBe(true);
  });
});

describe('prevailing wind and game length', () => {
  it('East only: four mános, all East, ends after the fourth passes', () => {
    const states = playUntilDone(PINOY_STANDARD, 2, nonDealerWin);
    expect(states.map((s) => s.dealer)).toEqual([2, 3, 0, 1, 2]);
    expect(states.map((s) => s.prevailingWind)).toEqual([0, 0, 0, 0, 0]);
    expect(states.slice(0, 4).map(handInRound)).toEqual([1, 2, 3, 4]);
    expect(states.at(-1)!.finished).toBe(true);
    expect(states.at(-1)!.handsPlayed).toBe(4);
  });

  it('East + South: the wind turns South after four passes and the game ends after eight', () => {
    const states = playUntilDone(rulesWith({ match: { length: 'eastSouth' } }), 0, nonDealerWin);
    expect(states.map((s) => s.prevailingWind)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 1]);
    expect(states.at(-1)!.finished).toBe(true);
  });

  it('Full game: East, South, West, North; retained hands do not advance the wind', () => {
    let n = 0;
    const states = playUntilDone(rulesWith({ match: { length: 'full' } }), 1, (p) => (n++ % 3 === 0 ? win(p.dealer) : nonDealerWin(p)));
    const winds = states.map((s) => s.prevailingWind);
    expect(winds.filter((w, i) => i > 0 && w !== winds[i - 1])).toEqual([1, 2, 3]); // E→S→W→N, each once
    expect(states.at(-1)!.rotation).toBe(16);
    expect(states.at(-1)!.handsPlayed).toBeGreaterThan(16);
    // wind never moves backwards and each wind has exactly 4 different mános
    for (let w = 0; w < 4; w++) expect(new Set(states.filter((s) => s.prevailingWind === w && !s.finished).map((s) => s.dealer)).size).toBe(4);
  });

  it('a máno who keeps winning extends the last round', () => {
    let p = initialProgress(0);
    for (let i = 0; i < 3; i++) p = advance(p, nonDealerWin(p), PINOY_STANDARD).next;
    for (let i = 0; i < 5; i++) {
      p = advance(p, win(p.dealer), PINOY_STANDARD).next;
      expect(p.finished).toBe(false);
    }
    expect(advance(p, nonDealerWin(p), PINOY_STANDARD).next.finished).toBe(true);
  });

  it('fixed hand count ends after N hands, counting draws and retained deals', () => {
    const rules = rulesWith({ match: { length: 'hands', hands: 5 } });
    const states = playUntilDone(rules, 0, () => DRAW);
    expect(states).toHaveLength(6);
    expect(states.at(-1)).toMatchObject({ finished: true, handsPlayed: 5, dealer: 0, dealerStreak: 5 });
  });

  it('refuses to advance a finished match', () => {
    const done = playUntilDone(PINOY_STANDARD, 0, nonDealerWin).at(-1)!;
    expect(() => advance(done, DRAW, PINOY_STANDARD)).toThrow(/already over/);
  });
});

describe('jai alai', () => {
  const ja = rulesWith({ match: { length: 'jaiAlai' } });

  it('awards a marker per win plus one for búnot; first to 5 takes the pot and ends the match', () => {
    let p = initialProgress(0);
    p = advance(p, win(1, true), ja).next; // 2
    p = advance(p, win(1), ja).next; // 3
    p = advance(p, win(3), ja).next;
    expect(p.jaiAlai.markers).toEqual([0, 3, 0, 1]);
    const r = advance(p, win(1, true), ja); // 5
    expect(r.jaiAlaiWinner).toBe(1);
    expect(r.next.finished).toBe(true);
    expect(r.next.jaiAlai.potsWon).toEqual([0, 1, 0, 0]);
    expect(r.next.jaiAlai.markers).toEqual([0, 0, 0, 0]);
  });

  it('carries excess markers over and runs as a side pot without ending the match', () => {
    const side = rulesWith({ jaiAlai: { sidePot: true, markersPerAmbition: 1 } });
    let p = initialProgress(0);
    p = advance(p, win(2, false, 1), side).next; // 2
    const r = advance(p, win(2, true, 2), side); // 2 + 1 + 1 + 2 = 6 → pot, carry 1
    expect(r.jaiAlaiWinner).toBe(2);
    expect(r.next.jaiAlai.markers).toEqual([0, 0, 1, 0]);
    expect(r.next.finished).toBe(false);
  });

  it('ignores markers when jai alai is off', () => {
    expect(advance(initialProgress(0), win(1, true), PINOY_STANDARD).next.jaiAlai.markers).toEqual([0, 0, 0, 0]);
  });
});

describe('multiple winners and descriptions', () => {
  it('multiple winners need multipleWin = "all"; the máno keeps the deal if among them', () => {
    const two: HandOutcome = { kind: 'win', winners: [2, 0], selfDraw: false };
    expect(() => advance(initialProgress(0), two, PINOY_STANDARD)).toThrow(/multipleWin/);
    const all = rulesWith({ claims: { multipleWin: 'all' } });
    expect(advance(initialProgress(0), two, all).dealerRetained).toBe(true);
    expect(() => advance(initialProgress(0), { kind: 'win', winners: [], selfDraw: false }, all)).toThrow();
  });

  it('describes the current hand', () => {
    let p = initialProgress(0);
    expect(describeProgress(p, PINOY_STANDARD)).toBe('East round · hand 1 of 4');
    p = advance(p, win(0), PINOY_STANDARD).next;
    expect(describeProgress(p, PINOY_STANDARD)).toBe('East round · hand 1 of 4 · máno streak 1');
    expect(describeProgress(initialProgress(0), rulesWith({ match: { length: 'hands', hands: 8 } }))).toBe('Hand 1 of 8');
  });
});
