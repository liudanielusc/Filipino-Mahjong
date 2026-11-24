// Hand setup (docs/RULES.md §5): break the wall, deal 16 each (17 to the máno), replace flowers,
// pay deal-time instants and reveal the joker. Everything is driven by the seeded RNG, or by an
// explicit wall order for scripted hands. The bisaklat check needs the hand solver (Phase 3).

import { isSuited, type Kind } from '../rules/catalog';
import type { InstantId, RulesConfig } from '../rules/schema';
import { buildTileSet, type TileId, type TileSet } from '../rules/tileset';
import { type DiceRoll, diceTotal, isDoubles, rollDice } from './dice';
import type { Rng } from './rng';
import { shuffleInPlace } from './rng';
import { type Seat, SEATS, type Wind, seatWinds } from './seating';
import type { Payment } from './types';
import { instantPayments } from './instants';
import { type Wall, type WallBreak, breakWall, buildWall, drawBack, drawFront, drawFrontMany, removeFromWall, wallFromOrder } from './wall';

export interface PlayerSetup {
  concealed: TileId[];
  flowers: TileId[];
  everHadFlower: boolean;
  thirteenFlowersPaid: boolean;
}

export interface JokerState {
  enabled: boolean;
  dice?: DiceRoll;
  indicator?: TileId;
  kind?: Kind;
  /** Copies of the joker kind that act as jokers (3 when the indicator stays out of play). */
  liveCopies: number;
  indicatorInWall: boolean;
  flowersToDealer: TileId[];
}

export type SetupEvent =
  | { type: 'breakWall'; brk: WallBreak }
  | { type: 'deal'; seat: Seat; tiles: TileId[] }
  | { type: 'flowerReplacement'; seat: Seat; flowers: TileId[]; replacements: TileId[] }
  | { type: 'jokerReveal'; dice: DiceRoll; indicator: TileId | null; flowersToDealer: TileId[] }
  | { type: 'instant'; reason: InstantId; seat: Seat; payments: Payment[] };

export interface HandSetup {
  dealer: Seat;
  seatWinds: Wind[];
  wall: Wall;
  wallBreak: WallBreak;
  /** True when the doubles rule is on and the break roll was doubles. */
  doubles: boolean;
  players: PlayerSetup[];
  joker: JokerState;
  instants: Payment[];
  events: SetupEvent[];
}

export interface SetupOptions {
  rules: RulesConfig;
  dealer: Seat;
  rng: Rng;
  /** Exact draw order (front first). Must contain every tile id of the set exactly once. */
  wallOrder?: readonly TileId[];
}

const DEAL_PASSES = 2;
const TILES_PER_PASS = 8;

export function setupHand(opts: SetupOptions): HandSetup {
  const { rules, dealer, rng } = opts;
  const tiles = buildTileSet(rules);

  const breakDice = rollDice(rng);
  const wallBreak = breakWall(breakDice, dealer, tiles.size, rules.setup.forbidOwnWall);
  let wall: Wall;
  if (opts.wallOrder) {
    if (opts.wallOrder.length !== tiles.size) {
      throw new Error(`wallOrder has ${opts.wallOrder.length} tiles; this ruleset uses ${tiles.size}`);
    }
    wall = wallFromOrder(opts.wallOrder, rules.wall.reservedTiles);
  } else {
    wall = buildWall(tiles, rng, wallBreak, rules.wall.reservedTiles);
  }

  const setup: HandSetup = {
    dealer,
    seatWinds: seatWinds(dealer),
    wall,
    wallBreak,
    doubles: rules.scoring.doublesRule && isDoubles(breakDice),
    players: SEATS.map(() => ({ concealed: [], flowers: [], everHadFlower: false, thirteenFlowersPaid: false })),
    joker: { enabled: rules.joker.enabled, liveCopies: 0, indicatorInWall: false, flowersToDealer: [] },
    instants: [],
    events: [{ type: 'breakWall', brk: wallBreak }],
  };

  deal(setup);
  if (rules.joker.enabled && rules.joker.revealTiming === 'beforeFlowers') revealJoker(setup, rules, tiles, rng);
  replaceFlowers(setup, tiles);
  payDealInstants(setup, rules);
  if (rules.joker.enabled && rules.joker.revealTiming === 'afterFlowers') revealJoker(setup, rules, tiles, rng);
  for (const seat of SEATS) checkThirteenFlowers(setup, rules, seat);
  return setup;
}

function seatOrder(dealer: Seat): Seat[] {
  return SEATS.map((i) => ((dealer + i) % 4) as Seat);
}

function deal(setup: HandSetup): void {
  for (let pass = 0; pass < DEAL_PASSES; pass++) {
    for (const seat of seatOrder(setup.dealer)) {
      const got = drawFrontMany(setup.wall, TILES_PER_PASS);
      setup.players[seat]!.concealed.push(...got);
      setup.events.push({ type: 'deal', seat, tiles: got });
    }
  }
  const extra = drawFront(setup.wall);
  if (extra === null) throw new Error('Wall ran out during the deal');
  setup.players[setup.dealer]!.concealed.push(extra);
  setup.events.push({ type: 'deal', seat: setup.dealer, tiles: [extra] });
}

/**
 * Rounds of replacement in turn order from the máno: each player exposes every flower in hand and
 * takes as many replacements from the flower wall; repeat until no concealed hand holds a flower.
 */
export function replaceFlowers(setup: HandSetup, tiles: TileSet): void {
  const isFlower = (t: TileId) => tiles.roleOf[tiles.kindOf[t]!] === 'flower';
  let again = true;
  while (again) {
    again = false;
    for (const seat of seatOrder(setup.dealer)) {
      const p = setup.players[seat]!;
      const flowers = p.concealed.filter(isFlower);
      if (flowers.length === 0) continue;
      p.concealed = p.concealed.filter((t) => !isFlower(t));
      p.flowers.push(...flowers);
      p.everHadFlower = true;
      const replacements: TileId[] = [];
      for (let i = 0; i < flowers.length; i++) {
        const r = drawBack(setup.wall);
        if (r === null) throw new Error('Wall ran out during flower replacement');
        replacements.push(r);
      }
      p.concealed.push(...replacements);
      setup.events.push({ type: 'flowerReplacement', seat, flowers, replacements });
      again = true;
    }
  }
}

function recordInstant(setup: HandSetup, rules: RulesConfig, reason: InstantId, seat: Seat): void {
  const payments = instantPayments(rules, reason, seat, setup.doubles);
  if (payments.length === 0) return;
  setup.instants.push(...payments);
  setup.events.push({ type: 'instant', reason, seat, payments });
}

function payDealInstants(setup: HandSetup, rules: RulesConfig): void {
  for (const seat of seatOrder(setup.dealer)) {
    const n = setup.players[seat]!.flowers.length;
    if (n === 0) recordInstant(setup, rules, 'noFlowersAtDeal', seat);
    else if (n === 1) recordInstant(setup, rules, 'oneFlowerAtDeal', seat);
  }
}

/** Trece flores: paid once per hand, the moment a player holds 13 flowers. Reused during play. */
export function checkThirteenFlowers(setup: Pick<HandSetup, 'players' | 'instants' | 'events' | 'doubles'>, rules: RulesConfig, seat: Seat): void {
  const p = setup.players[seat]!;
  if (p.thirteenFlowersPaid || p.flowers.length < 13) return;
  p.thirteenFlowersPaid = true;
  recordInstant(setup as HandSetup, rules, 'thirteenFlowers', seat);
}

/**
 * The máno rolls, counts that many stacks from the flower-wall end and flips the top tile.
 * Flowers found on the way go to the máno (when configured); tiles that cannot be the joker are
 * skipped. Search order: toward the flower end first, then back toward the draw end.
 */
function revealJoker(setup: HandSetup, rules: RulesConfig, tiles: TileSet, rng: Rng): void {
  const { wall } = setup;
  const dice = rollDice(rng);
  const start = Math.min(Math.max(wall.front, wall.back - 2 * diceTotal(dice)), wall.back - 1);
  const candidates: TileId[] = [];
  for (let i = start; i < wall.back; i++) candidates.push(wall.tiles[i]!);
  for (let i = start - 1; i >= wall.front; i--) candidates.push(wall.tiles[i]!);

  const eligible = (kind: Kind) =>
    rules.joker.indicatorKinds === 'suited' ? isSuited(kind) : tiles.roleOf[kind] === 'playable';
  const dealer = setup.players[setup.dealer]!;
  const flowersToDealer: TileId[] = [];
  let indicator: TileId | null = null;

  for (const id of candidates) {
    const kind = tiles.kindOf[id]!;
    if (tiles.roleOf[kind] === 'flower') {
      if (rules.joker.flippedFlowersToDealer) {
        removeFromWall(wall, id);
        dealer.flowers.push(id);
        dealer.everHadFlower = true;
        flowersToDealer.push(id);
      }
      continue;
    }
    if (!eligible(kind)) continue;
    indicator = id;
    break;
  }

  setup.joker.dice = dice;
  setup.joker.flowersToDealer = flowersToDealer;
  if (indicator !== null) {
    setup.joker.indicator = indicator;
    setup.joker.kind = tiles.kindOf[indicator]!;
    setup.joker.liveCopies = rules.joker.liveCopies;
    if (rules.joker.liveCopies === 3) removeFromWall(wall, indicator);
    setup.joker.indicatorInWall = rules.joker.liveCopies === 4;
  }
  setup.events.push({ type: 'jokerReveal', dice, indicator, flowersToDealer });
}

/** Tile ids that act as jokers this hand (the indicator is excluded when it stays out of play). */
export function jokerTileIds(setup: Pick<HandSetup, 'joker'>, tiles: TileSet): TileId[] {
  const { kind, indicator, liveCopies } = setup.joker;
  if (kind === undefined) return [];
  const ids = tiles.idsByKind[kind] ?? [];
  return liveCopies === 3 ? ids.filter((t) => t !== indicator) : [...ids];
}

export interface FirstDealerResult {
  dealer: Seat;
  /** Each round of dice: the seats that rolled and what they rolled (re-rolls on ties). */
  diceRounds: { seat: Seat; dice: DiceRoll }[][];
  /** For 'windDraw': the wind each seat drew. */
  windsDrawn?: Wind[];
}

export function chooseFirstDealer(rules: RulesConfig, rng: Rng): FirstDealerResult {
  const mode = rules.setup.firstDealer;
  if (typeof mode === 'number') return { dealer: mode, diceRounds: [] };
  if (mode === 'windDraw') {
    const winds = shuffleInPlace([0, 1, 2, 3] as Wind[], rng);
    return { dealer: winds.indexOf(0) as Seat, diceRounds: [], windsDrawn: winds };
  }
  const diceRounds: { seat: Seat; dice: DiceRoll }[][] = [];
  let contenders: Seat[] = [...SEATS];
  while (contenders.length > 1) {
    const round = contenders.map((seat) => ({ seat, dice: rollDice(rng) }));
    diceRounds.push(round);
    const best = Math.max(...round.map((r) => diceTotal(r.dice)));
    contenders = round.filter((r) => diceTotal(r.dice) === best).map((r) => r.seat);
  }
  return { dealer: contenders[0]!, diceRounds };
}
