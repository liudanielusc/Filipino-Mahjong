import { describe, expect, it } from 'vitest';
import { chooseFirstDealer, jokerTileIds, setupHand, type HandSetup } from '../../src/engine/setup';
import { createRng } from '../../src/engine/rng';
import { liveTiles } from '../../src/engine/wall';
import { isHonor, isSuited } from '../../src/rules/catalog';
import { customizeRules } from '../../src/rules/merge';
import { CLASSIC_NO_JOKER, PINOY_STANDARD, VISAYAN } from '../../src/rules/presets';
import type { RulesConfig } from '../../src/rules/schema';
import { buildTileSet } from '../../src/rules/tileset';
import { parseKinds } from '../../src/engine/notation';
import { scriptedWall } from '../helpers/scripted';
import type { Seat } from '../../src/engine/seating';

const identity = (n: number) => Array.from({ length: n }, (_, i) => i);
const balances = (s: HandSetup) => {
  const b = [0, 0, 0, 0];
  for (const p of s.instants) {
    b[p.from]! -= p.amount;
    b[p.to]! += p.amount;
  }
  return b;
};

function checkInvariants(s: HandSetup, rules: RulesConfig) {
  const tiles = buildTileSet(rules);
  s.players.forEach((p, seat) => {
    expect(p.concealed).toHaveLength(seat === s.dealer ? 17 : 16);
    p.concealed.forEach((t) => expect(tiles.roleOf[tiles.kindOf[t]!]).toBe('playable'));
    p.flowers.forEach((t) => expect(tiles.roleOf[tiles.kindOf[t]!]).toBe('flower'));
    expect(p.everHadFlower).toBe(p.flowers.length > 0);
  });
  const everywhere = [
    ...s.players.flatMap((p) => [...p.concealed, ...p.flowers]),
    ...liveTiles(s.wall),
    ...(s.joker.indicator !== undefined && !s.joker.indicatorInWall ? [s.joker.indicator] : []),
  ];
  expect(everywhere).toHaveLength(tiles.size);
  expect(new Set(everywhere).size).toBe(tiles.size);
  expect(balances(s).reduce((a, b) => a + b, 0)).toBe(0);
  s.instants.forEach((p) => {
    expect(p.from).not.toBe(p.to);
    expect(p.amount).toBeGreaterThan(0);
  });
}

describe('deal', () => {
  it('deals 16 to each player and 17 to the máno, in passes of 8, for every dealer', () => {
    for (const dealer of [0, 1, 2, 3] as Seat[]) {
      const s = setupHand({ rules: CLASSIC_NO_JOKER, dealer, rng: createRng(`deal-${dealer}`), wallOrder: identity(144) });
      const deals = s.events.filter((e) => e.type === 'deal');
      expect(deals.map((e) => (e.type === 'deal' ? [e.seat, e.tiles.length] : []))).toEqual([
        ...[0, 1, 2, 3].map((i) => [(dealer + i) % 4, 8]),
        ...[0, 1, 2, 3].map((i) => [(dealer + i) % 4, 8]),
        [dealer, 1],
      ]);
      // identity order: the máno's first 8 are tiles 0..7
      expect(s.players[dealer]!.concealed.slice(0, 8)).toEqual(identity(8));
      expect(s.seatWinds[dealer]).toBe(0);
      checkInvariants(s, CLASSIC_NO_JOKER);
    }
  });

  it('is deterministic for a seed and holds every invariant across many seeds', () => {
    const a = setupHand({ rules: PINOY_STANDARD, dealer: 2, rng: createRng('same') });
    const b = setupHand({ rules: PINOY_STANDARD, dealer: 2, rng: createRng('same') });
    expect(a).toEqual(b);
    for (let i = 0; i < 300; i++) {
      for (const rules of [PINOY_STANDARD, CLASSIC_NO_JOKER, VISAYAN]) {
        const s = setupHand({ rules, dealer: (i % 4) as Seat, rng: createRng(`inv-${i}`) });
        checkInvariants(s, rules);
      }
    }
  });

  it('rejects a scripted wall of the wrong size', () => {
    expect(() => setupHand({ rules: PINOY_STANDARD, dealer: 0, rng: createRng('x'), wallOrder: identity(10) })).toThrow(/wallOrder/);
  });
});

describe('flower replacement', () => {
  const hands: [string, string, string, string] = [
    '11122233344455m 1z 1f 6p', // máno: East wind and Plum are flowers
    '666777888999m 1122p',
    '3344556677889p 123s',
    '445566778899s 2233p',
  ];

  it('replaces from the flower wall in rounds until no hand holds a flower', () => {
    const order = scriptedWall(CLASSIC_NO_JOKER, { hands, back: '2z 5m 3m' });
    const s = setupHand({ rules: CLASSIC_NO_JOKER, dealer: 0, rng: createRng('f'), wallOrder: order });
    const tiles = buildTileSet(CLASSIC_NO_JOKER);
    const kinds = (ids: number[]) => ids.map((t) => tiles.kindOf[t]);
    expect(kinds(s.players[0]!.flowers)).toEqual(parseKinds('1z 1f 2z'));
    const repl = s.events.filter((e) => e.type === 'flowerReplacement');
    expect(repl).toHaveLength(2);
    expect(repl.map((e) => (e.type === 'flowerReplacement' ? kinds(e.replacements) : []))).toEqual([parseKinds('2z 5m'), parseKinds('3m')]);
    expect(kinds(s.players[0]!.concealed).filter((k) => k === 4)).toHaveLength(3); // three 5m
    expect(s.wall.back).toBe(144 - 3);
    checkInvariants(s, CLASSIC_NO_JOKER);
  });

  it('pays sin flores at the deal to every player without a flower', () => {
    const order = scriptedWall(CLASSIC_NO_JOKER, { hands, back: '2z 5m 3m' });
    const s = setupHand({ rules: CLASSIC_NO_JOKER, dealer: 0, rng: createRng('f'), wallOrder: order });
    expect(s.instants.filter((p) => p.reason === 'noFlowersAtDeal')).toHaveLength(9);
    expect(balances(s)).toEqual([-3, 1, 1, 1]);
  });

  it('pays "1 flower" only when the table uses it', () => {
    const oneFlower = customizeRules(CLASSIC_NO_JOKER, { scoring: { table: { instants: { oneFlowerAtDeal: { enabled: true, value: 1 } } } } });
    const h: typeof hands = ['11122233344455m 1f 6p 7p', hands[1], hands[2], hands[3]];
    const s = setupHand({ rules: oneFlower, dealer: 0, rng: createRng('f'), wallOrder: scriptedWall(oneFlower, { hands: h, back: '5m' }) });
    expect(s.instants.filter((p) => p.reason === 'oneFlowerAtDeal' && p.to === 0)).toHaveLength(3);
  });
});

describe('joker reveal', () => {
  // Identity order: suited tiles 0..107 come first, so the deal holds no flowers and the last
  // 36 tiles of the wall (ids 108..143) are all flowers. Wherever the dice land in that block,
  // every flower goes to the máno and the first suited tile, id 107 (9s), becomes the joker.
  it('flips past flowers (giving them to the máno) to the first suited tile', () => {
    const s = setupHand({ rules: PINOY_STANDARD, dealer: 1, rng: createRng('j'), wallOrder: identity(144) });
    expect(s.joker.indicator).toBe(107);
    expect(s.joker.kind).toBe(26);
    expect(s.joker.liveCopies).toBe(3);
    expect(s.joker.indicatorInWall).toBe(false);
    expect(s.joker.flowersToDealer).toHaveLength(36);
    expect(s.players[1]!.flowers).toHaveLength(36);
    expect(liveTiles(s.wall)).not.toContain(107);
    expect(jokerTileIds(s, buildTileSet(PINOY_STANDARD))).toEqual([104, 105, 106]);
    // all four had no flowers at the deal; then the máno reached 13 flowers
    expect(s.instants.filter((p) => p.reason === 'noFlowersAtDeal')).toHaveLength(12);
    expect(s.instants.filter((p) => p.reason === 'thirteenFlowers' && p.to === 1)).toHaveLength(3);
    checkInvariants(s, PINOY_STANDARD);
  });

  it('flips the tile the dice point at when it is suited', () => {
    // Suited tiles dealt, then the 36 flowers in the middle, then suited tiles at the flower end.
    const order = [...identity(65), ...identity(36).map((i) => 108 + i), ...identity(43).map((i) => 65 + i)];
    for (let i = 0; i < 30; i++) {
      const s = setupHand({ rules: PINOY_STANDARD, dealer: 0, rng: createRng(`jk-${i}`), wallOrder: order });
      const t = s.joker.dice![0] + s.joker.dice![1];
      expect(s.joker.indicator).toBe(order[144 - 2 * t]); // t stacks from the flower end, top tile
      expect(s.joker.flowersToDealer).toHaveLength(0);
      expect(isSuited(s.joker.kind!)).toBe(true);
      checkInvariants(s, PINOY_STANDARD);
    }
  });

  it('keeps the indicator in the wall when all 4 copies are wild', () => {
    const four = customizeRules(PINOY_STANDARD, { joker: { liveCopies: 4 } });
    const s = setupHand({ rules: four, dealer: 0, rng: createRng('j'), wallOrder: identity(144) });
    expect(s.joker.indicatorInWall).toBe(true);
    expect(liveTiles(s.wall)).toContain(107);
    expect(jokerTileIds(s, buildTileSet(four))).toEqual([104, 105, 106, 107]);
    checkInvariants(s, four);
  });

  it('leaves flipped flowers in the wall when they do not go to the máno', () => {
    const keep = customizeRules(PINOY_STANDARD, { joker: { flippedFlowersToDealer: false } });
    const s = setupHand({ rules: keep, dealer: 0, rng: createRng('j'), wallOrder: identity(144) });
    expect(s.joker.indicator).toBe(107);
    expect(s.players[0]!.flowers).toHaveLength(0);
    checkInvariants(s, keep);
  });

  it('can reveal before flower replacement, which changes who gets sin flores', () => {
    const before = customizeRules(PINOY_STANDARD, { joker: { revealTiming: 'beforeFlowers' } });
    const s = setupHand({ rules: before, dealer: 0, rng: createRng('j'), wallOrder: identity(144) });
    const sinFlores = s.instants.filter((p) => p.reason === 'noFlowersAtDeal');
    expect(new Set(sinFlores.map((p) => p.to))).toEqual(new Set([1, 2, 3]));
    checkInvariants(s, before);
  });

  it('is off when jokers are off', () => {
    const s = setupHand({ rules: CLASSIC_NO_JOKER, dealer: 0, rng: createRng('j'), wallOrder: identity(144) });
    expect(s.joker.kind).toBeUndefined();
    expect(s.events.some((e) => e.type === 'jokerReveal')).toBe(false);
    expect(jokerTileIds(s, buildTileSet(CLASSIC_NO_JOKER))).toEqual([]);
  });

  it('Visayan jokers may be honors', () => {
    const s = setupHand({ rules: VISAYAN, dealer: 0, rng: createRng('v'), wallOrder: identity(144) });
    expect(isHonor(s.joker.kind!)).toBe(true);
    expect(s.players[0]!.flowers.every((t) => buildTileSet(VISAYAN).kindOf[t]! >= 34)).toBe(true);
    checkInvariants(s, VISAYAN);
  });
});

describe('doubles', () => {
  it('doubles deal-time instants when the break roll is doubles and the rule is on', () => {
    const rules = customizeRules(CLASSIC_NO_JOKER, { scoring: { doublesRule: true } });
    let found = 0;
    for (let i = 0; i < 200 && found < 3; i++) {
      const s = setupHand({ rules, dealer: 0, rng: createRng(`d-${i}`), wallOrder: identity(144) });
      const amounts = new Set(s.instants.map((p) => p.amount));
      if (s.doubles) {
        found++;
        expect(amounts).toEqual(new Set([2]));
      } else {
        expect(amounts).toEqual(new Set([1]));
      }
    }
    expect(found).toBe(3);
  });
});

describe('first dealer', () => {
  it('dice: the highest roller deals, ties re-roll', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const r = chooseFirstDealer(PINOY_STANDARD, createRng(`fd-${i}`));
      seen.add(r.dealer);
      const last = r.diceRounds.at(-1)!;
      const best = Math.max(...last.map((x) => x.dice[0] + x.dice[1]));
      expect(last.filter((x) => x.dice[0] + x.dice[1] === best).map((x) => x.seat)).toEqual([r.dealer]);
      r.diceRounds.slice(1).forEach((round, k) => expect(round.length).toBeLessThanOrEqual(r.diceRounds[k]!.length));
    }
    expect(seen).toEqual(new Set([0, 1, 2, 3]));
  });

  it('wind draw: whoever draws East deals', () => {
    const rules = customizeRules(PINOY_STANDARD, { setup: { firstDealer: 'windDraw' } });
    const r = chooseFirstDealer(rules, createRng('wd'));
    expect([...r.windsDrawn!].sort()).toEqual([0, 1, 2, 3]);
    expect(r.windsDrawn![r.dealer]).toBe(0);
  });

  it('a fixed seat always deals', () => {
    const rules = customizeRules(PINOY_STANDARD, { setup: { firstDealer: 2 } });
    expect(chooseFirstDealer(rules, createRng('x')).dealer).toBe(2);
  });
});
