import { describe, expect, it } from 'vitest';
import { createRng, rngFromState, shuffleInPlace } from '../../src/engine/rng';
import { diceTotal, isDoubles, rollDice } from '../../src/engine/dice';
import { SEATS, chowClaimant, nextSeat, prevSeat, seatOfWind, seatWind, seatWinds, seatsAfter, turnDistance } from '../../src/engine/seating';
import {
  breakWall, buildWall, drawBack, drawFront, drawableLeft, isExhausted, liveTiles, removeFromWall, tilesLeft, wallFromOrder,
} from '../../src/engine/wall';
import { buildTileSet } from '../../src/rules/tileset';
import { PINOY_STANDARD } from '../../src/rules/presets';

describe('rng', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const a = createRng('seed-1'), b = createRng('seed-1'), c = createRng('seed-2');
    const seqA = Array.from({ length: 20 }, () => a.next());
    expect(Array.from({ length: 20 }, () => b.next())).toEqual(seqA);
    expect(Array.from({ length: 20 }, () => c.next())).not.toEqual(seqA);
    seqA.forEach((x) => expect(x >= 0 && x < 1).toBe(true));
  });

  it('resumes exactly from a saved state', () => {
    const a = createRng('resume');
    for (let i = 0; i < 7; i++) a.next();
    const saved = JSON.parse(JSON.stringify(a.state()));
    const b = rngFromState(saved);
    expect(Array.from({ length: 10 }, () => b.next())).toEqual(Array.from({ length: 10 }, () => a.next()));
  });

  it('int() stays in range and rejects bad bounds', () => {
    const r = createRng('int');
    for (let i = 0; i < 1000; i++) {
      const v = r.int(6);
      expect(Number.isInteger(v) && v >= 0 && v < 6).toBe(true);
    }
    expect(() => r.int(0)).toThrow();
    expect(() => r.int(2.5)).toThrow();
  });

  it('shuffle is a permutation and roughly uniform', () => {
    const r = createRng('shuffle');
    const firstCounts = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) {
      const arr = shuffleInPlace([0, 1, 2, 3], r);
      expect([...arr].sort()).toEqual([0, 1, 2, 3]);
      firstCounts[arr[0]!]!++;
    }
    // chi-square, 3 degrees of freedom: 16.27 is p = 0.001
    const chi = firstCounts.reduce((s, n) => s + (n - 1000) ** 2 / 1000, 0);
    expect(chi).toBeLessThan(16.27);
  });

  it('dice are two d6', () => {
    const r = createRng('dice');
    const totals = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const d = rollDice(r);
      expect(d[0] >= 1 && d[0] <= 6 && d[1] >= 1 && d[1] <= 6).toBe(true);
      totals.add(diceTotal(d));
    }
    expect([...totals].sort((x, y) => x - y)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(isDoubles([3, 3])).toBe(true);
    expect(isDoubles([3, 4])).toBe(false);
  });
});

describe('seating and winds', () => {
  it('turn order runs bottom → right → top → left', () => {
    expect(SEATS.map(nextSeat)).toEqual([1, 2, 3, 0]);
    expect(SEATS.map(prevSeat)).toEqual([3, 0, 1, 2]);
    expect(turnDistance(3, 1)).toBe(2);
    expect(seatsAfter(2)).toEqual([3, 0, 1]);
  });

  it('the máno is East and winds follow turn order, for every dealer', () => {
    expect(seatWinds(0)).toEqual([0, 1, 2, 3]);
    expect(seatWinds(1)).toEqual([3, 0, 1, 2]);
    expect(seatWinds(2)).toEqual([2, 3, 0, 1]);
    expect(seatWinds(3)).toEqual([1, 2, 3, 0]);
    for (const dealer of SEATS) {
      expect(seatWind(dealer, dealer)).toBe(0);
      for (const w of [0, 1, 2, 3] as const) expect(seatWind(seatOfWind(w, dealer), dealer)).toBe(w);
    }
  });

  it('the human seat is not tied to East', () => {
    expect(new Set(SEATS.map((d) => seatWind(0, d)))).toEqual(new Set([0, 1, 2, 3]));
  });

  it('only the next player may chow a discard', () => {
    expect(SEATS.map(chowClaimant)).toEqual([1, 2, 3, 0]);
  });
});

describe('wall', () => {
  const tiles = buildTileSet(PINOY_STANDARD);

  it('breaks the wall counting counter-clockwise from the máno, skipping the máno\'s own wall', () => {
    expect(breakWall([1, 1], 0, 144, true).wallSeat).toBe(1); // 2 → right-hand wall
    expect(breakWall([3, 4], 0, 144, true).wallSeat).toBe(2); // 7 → across
    expect(breakWall([2, 2], 0, 144, true).wallSeat).toBe(3); // 4 → left
    expect(breakWall([2, 3], 0, 144, true).wallSeat).toBe(1); // 5 → own wall, forbidden → next
    expect(breakWall([2, 3], 0, 144, false).wallSeat).toBe(0);
    expect(breakWall([3, 4], 2, 144, true).wallSeat).toBe(0); // 7 from seat 2 → across = seat 0
    const b = breakWall([6, 6], 1, 144, true);
    expect(b.stacksPerWall).toBe(18);
    expect(b.stack).toBe(12);
    expect(b.ringStartStack).toBe((((1 + 11) % 4) * 18 + 12) % 72);
  });

  it('builds a full shuffled wall, deterministic per seed', () => {
    const brk = breakWall([3, 4], 0, 144, true);
    const w1 = buildWall(tiles, createRng('w'), brk, 0);
    const w2 = buildWall(tiles, createRng('w'), brk, 0);
    expect(w1.tiles).toEqual(w2.tiles);
    expect([...w1.tiles].sort((a, b) => a - b)).toEqual(Array.from({ length: 144 }, (_, i) => i));
    expect(tilesLeft(w1)).toBe(144);
  });

  it('draws from the front and the back until the ends meet', () => {
    const w = wallFromOrder([10, 11, 12, 13, 14]);
    expect(drawFront(w)).toBe(10);
    expect(drawBack(w)).toBe(14);
    expect(drawBack(w)).toBe(13);
    expect(liveTiles(w)).toEqual([11, 12]);
    expect(drawFront(w)).toBe(11);
    expect(drawFront(w)).toBe(12);
    expect(isExhausted(w)).toBe(true);
    expect(drawFront(w)).toBeNull();
    expect(drawBack(w)).toBeNull();
  });

  it('honours reserved tiles', () => {
    const w = wallFromOrder([1, 2, 3, 4], 2);
    expect(drawableLeft(w)).toBe(2);
    drawFront(w);
    drawBack(w);
    expect(isExhausted(w)).toBe(true);
    expect(tilesLeft(w)).toBe(2);
  });

  it('removes a specific live tile and rejects duplicates or dead tiles', () => {
    const w = wallFromOrder([5, 6, 7, 8]);
    drawFront(w);
    removeFromWall(w, 7);
    expect(liveTiles(w)).toEqual([6, 8]);
    expect(() => removeFromWall(w, 5)).toThrow();
    expect(() => wallFromOrder([1, 1])).toThrow();
  });
});
