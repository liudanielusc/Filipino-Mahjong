// A tournament night: fair seats, honest sums, standings that follow, and nothing lost on the way.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS, memoryStore } from '../../src/persistence/storage';
import { PINOY_STANDARD } from '../../src/rules/presets';
import { record } from '../../src/scorer/game';
import { type Tourney, asText, canUndraw, draw, enter, finishSheet, isFinal, isOver, loadTourney, meetings, nextRound, openSheet, placePoints, problem, roundDone, saveTourney, scoreProblem, sheet, standings, start, undraw } from '../../src/tourney/tourney';
import { TourneyScreen } from '../../src/ui/tourney/TourneyScreen';

const names = (n: number) => Array.from({ length: n }, (_, i) => `P${i + 1}`);
const night = (n = 16, p: Partial<Parameters<typeof start>[0]> = {}) => start({ name: 'Pista', players: names(n), rules: PINOY_STANDARD, rounds: 4, finals: true, seed: 's', ...p });
/** Lower player numbers always win. */
const play = (t: Tourney): Tourney => { const r = t.played.length - 1; return t.played[r]!.tables.reduce((x, ps, i) => enter(x, r, i, ps.map((p) => [12, 4, -4, -12][ps.filter((q) => q < p).length]!)), t); };

describe('the draw', () => {
  it('seats everyone once a round, whatever the number of tables', () => {
    for (const n of [8, 12, 16, 20, 24, 28, 32]) {
      const t = draw('x', [], n);
      expect(t).toHaveLength(n / 4);
      expect(t.flat().sort((a, b) => a - b)).toEqual(names(n).map((_, i) => i));
    }
  });
  it('with 16 players nobody meets anyone twice for three rounds, and repeats stay rare after that', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      let t = night(16, { seed, rounds: 5, finals: false });
      const most = () => Math.max(...meetings(t.played, 16).flat());
      for (let i = 0; i < 2; i++) t = nextRound(play(t));
      expect(most()).toBe(1);
      for (let i = 0; i < 2; i++) t = nextRound(play(t));
      expect(most()).toBeLessThanOrEqual(2);
    }
  });
  it('eight players for seven rounds meet as evenly as a good hand-made schedule, near enough', () => {
    let t = night(8, { rounds: 7, finals: false });
    for (let i = 0; i < 6; i++) t = nextRound(play(t));
    const all = meetings(t.played, 8).flatMap((r, i) => r.filter((_, j) => j > i));
    expect(all.reduce((a, b) => a + b, 0)).toBe(7 * 12);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(2);
    expect(Math.max(...all)).toBeLessThanOrEqual(4);
  });
  it('spreads the first máno, and is the same again for the same night', () => {
    let t = night(16, { rounds: 4, finals: false });
    for (let i = 0; i < 3; i++) t = nextRound(play(t));
    const first = t.played.flatMap((r) => r.tables.map((x) => x[0]!));
    expect(Math.max(...names(16).map((_, p) => first.filter((x) => x === p).length))).toBeLessThanOrEqual(2);
    expect(draw('q', t.played, 16)).toEqual(draw('q', t.played, 16));
  });
});

describe('scores and standings', () => {
  it('points for places, shared when level', () => {
    expect(placePoints([5, -1, 0, -4])).toEqual([4, 1, 2, 0]);
    expect(placePoints([3, 3, -3, -3])).toEqual([3, 3, 0.5, 0.5]);
  });
  it('four scores have to add up to zero, in quarters', () => {
    expect(scoreProblem([4, -4, 0, 0])).toBeNull();
    expect(scoreProblem([4, -3, 0, 0])).toMatch(/add up to 0\.25/);
    expect(scoreProblem([0.5, -0.5, 0, 0])).toMatch(/quarters/);
    expect(scoreProblem([NaN, 0, 0, 0])).toMatch(/all four/);
    expect(() => enter(night(), 0, 0, [1, 0, 0, 0])).toThrow();
  });
  it('the last round seats the best four together, and the night ends with a winner', () => {
    let t = night();
    for (let i = 0; i < 3; i++) { expect(nextRound(t)).toBe(t); t = play(t); expect(roundDone(t.played.at(-1)!)).toBe(true); t = nextRound(t); }
    expect(isFinal(t, 3)).toBe(true);
    const before = standings({ ...t, played: t.played.slice(0, 3) });
    expect([...t.played[3]!.tables[0]!].sort()).toEqual(before.slice(0, 4).map((r) => r.player).sort());
    t = play(t);
    expect(isOver(t)).toBe(true);
    expect(nextRound(t)).toBe(t);
    const s = standings(t);
    expect(s[0]!.name).toBe('P1');
    expect(s.reduce((a, r) => a + r.points, 0)).toBe(4 * 4 * 7);
    expect(s.reduce((a, r) => a + r.units, 0)).toBe(0);
    expect(asText(t, 'standings')).toMatch(/^Pista, final standings\n1\. P1: 16 points, \+12\n/);
  });
  it('people who cannot be told apart share a place', () => {
    const t = night(8);
    expect(standings(t).every((r) => r.place === 1)).toBe(true);
    expect(asText(t, 'seats').split('\n')).toHaveLength(3);
  });
  it('a table kept hand by hand hands its balances over', () => {
    let t = night(8);
    const g = record(openSheet(t, 0, 1), [{ agreed: { seat: 2, method: 'selfDraw', value: 4 } }]);
    expect(g.names).toEqual(t.played[0]!.tables[1]!.map((p) => t.players[p]));
    t = finishSheet(sheet(t, 0, 1, g), 0, 1);
    const r = t.played[0]!.results[1]!;
    expect(r[2]).toBeGreaterThan(0);
    expect(r.reduce((a, b) => a + b, 0)).toBe(0);
    expect(t.played[0]!.results[0]).toBeNull();
  });
  it('a draw can be taken back until something is entered', () => {
    const one = play(night()), two = nextRound(one);
    expect(canUndraw(two)).toBe(true);
    expect(undraw(two)).toEqual(one);
    expect(canUndraw(enter(two, 1, 0, [0, 0, 0, 0]))).toBe(false);
    expect(canUndraw(one)).toBe(false);
  });
});

describe('starting and keeping a night', () => {
  it('says what is wrong with the list of players', () => {
    expect(problem({ players: names(4) })).toMatch(/at least 8/);
    expect(problem({ players: names(10) })).toMatch(/add 2 or leave out 2/);
    expect(problem({ players: [...names(7), 'p1'] })).toMatch(/on the list twice/);
    expect(problem({ players: names(36) })).toMatch(/most is 32/);
    expect(problem({ players: [...names(8), ' '] })).toBeNull();
  });
  it('comes back whole, and a damaged one is dropped', () => {
    const store = memoryStore(), t = nextRound(play(night()));
    saveTourney(store, t);
    expect(loadTourney(store)).toEqual(t);
    const bad = (f: (x: Tourney) => void) => { const x = structuredClone(t); f(x); store.set(STORAGE_KEYS.tourney, JSON.stringify(x)); return loadTourney(store); };
    expect(bad((x) => { x.played[0]!.results[0] = [1, 2, 3, 4]; })).toBeNull();
    expect(bad((x) => { x.played[1]!.tables[0]![0] = x.played[1]!.tables[1]![0]!; })).toBeNull();
    expect(bad((x) => { x.players.pop(); })).toBeNull();
    store.set(STORAGE_KEYS.tourney, '{');
    expect(loadTourney(store)).toBeNull();
    saveTourney(store, null);
    expect(store.get(STORAGE_KEYS.tourney)).toBeNull();
  });
  it('the screen shows the setup, a round and the winner', () => {
    const html = (t: Tourney | null) => renderToStaticMarkup(createElement(TourneyScreen, { tourney: t, customPresets: [], onChange: () => undefined, onBack: () => undefined }));
    expect(html(null)).toContain('Draw the seats');
    let t = night(8, { rounds: 2 });
    expect(html(t)).toContain('Round 1 of 2');
    expect(html(t)).toContain('Seat the finals');
    t = play(nextRound(play(t)));
    expect(html(t)).toContain('P1 wins the night.');
    expect(html(t)).not.toMatch(/NaN|undefined/);
  });
});
