// A win at a real table, as people describe it: who, how, which sets were open, which tiles were in the hand. This turns
// that into the facts the scoring engine already works from, so a hand scored at a table and a hand played in the app are
// worth the same by construction. No tile here was dealt by the app, so everything typed in is checked first.

import { ctxFor, kindOf } from '../engine/hand/input';
import type { Meld, WinMethod } from '../engine/hand/types';
import type { Seat } from '../engine/seating';
import { DRAGON_KINDS, type Kind, WIND_KINDS, kindInfo, rankOf, isSuited } from '../rules/catalog';
import type { RulesConfig } from '../rules/schema';
import type { TileId } from '../rules/tileset';
import { type WinScore, evaluateWin } from '../scoring/evaluate';
import type { WinFacts } from '../scoring/facts';
import { handOwnValue } from '../scoring/minimum';
import { BAHAY_PER_HAND, type HandInput, winningReadings } from '../solver/solver';

export type OpenType = 'chow' | 'pung' | 'kang' | 'secret' | 'sagasa' | 'beauty' | 'news';
/** The sets this table plays. Beauty (one of each dragon) and NEWS (one of each wind) are Visayan. */
export const openTypes = (rules: RulesConfig): OpenType[] => ['chow', 'pung', 'kang', 'secret', 'sagasa', ...(rules.visayan.beauty ? (['beauty'] as const) : []), ...(rules.visayan.news ? (['news'] as const) : [])];

export interface OpenSet {
  type: OpenType;
  /** The tile; for a chow, its lowest. Beauty and NEWS are always the same tiles, so theirs is not read. */
  kind: Kind;
}

export interface WinEntry {
  seat: Seat;
  method: WinMethod;
  from?: Seat;
  open: OpenSet[];
  /** Every other tile, the winning one included. */
  hand: Kind[];
  winning: Kind | null;
  /** The tile flipped as this hand's joker. Every copy of it in the hand is a joker. */
  flipped: Kind | null;
  flowers: number;
  /** Won before the table's early-win limit. */
  early: boolean;
  /** The other three copies of the winning tile were face up. */
  lastCopy: boolean;
}

/** Where the hand stands in the game, which the entry does not say. */
export interface TableContext {
  dealer: Seat;
  dealerStreak: number;
  doubles: boolean;
}

export const HAND_TILES = BAHAY_PER_HAND * 3 + 2;
export const tilesNeeded = (open: readonly OpenSet[]): number => HAND_TILES - 3 * open.length;
export function kindsOfSet(s: OpenSet): Kind[] {
  switch (s.type) {
    case 'chow': return [s.kind, s.kind + 1, s.kind + 2];
    case 'pung': return [s.kind, s.kind, s.kind];
    case 'beauty': return [...DRAGON_KINDS];
    case 'news': return [...WIND_KINDS];
    default: return [s.kind, s.kind, s.kind, s.kind];
  }
}

/** Copies of each tile that the entry uses, the flipped joker included where it stays out of play. */
export function copiesUsed(e: Pick<WinEntry, 'open' | 'hand' | 'flipped'>, rules: RulesConfig): Map<Kind, number> {
  const used = new Map<Kind, number>();
  const add = (k: Kind) => used.set(k, (used.get(k) ?? 0) + 1);
  e.open.forEach((s) => kindsOfSet(s).forEach(add));
  e.hand.forEach(add);
  if (rules.joker.enabled && e.flipped !== null && rules.joker.liveCopies === 3) add(e.flipped);
  return used;
}

/** Whether a set can be added: a chow has to run within one suit, and no tile exists five times. */
export function canOpen(e: WinEntry, s: OpenSet, rules: RulesConfig): boolean {
  if (e.open.length >= BAHAY_PER_HAND) return false;
  if (s.type === 'chow' && (!isSuited(s.kind) || rankOf(s.kind) > 7)) return false;
  if (e.hand.length > tilesNeeded([...e.open, s])) return false;
  return [...copiesUsed({ ...e, open: [...e.open, s] }, rules).values()].every((n) => n <= 4);
}
export const canHold = (e: WinEntry, k: Kind, rules: RulesConfig): boolean => e.hand.length < tilesNeeded(e.open) && (copiesUsed(e, rules).get(k) ?? 0) < 4;

/** What still has to be entered or put right, in words. null when the win can be scored. */
export function missing(e: WinEntry, rules: RulesConfig, at: TableContext): string | null {
  const need = tilesNeeded(e.open) - e.hand.length;
  if ((e.method === 'discard' || e.method === 'robbedSagasa') && e.from === undefined) return 'Say whose tile it was won on.';
  if (e.from === e.seat) return 'A player cannot win on their own discard.';
  if (e.method === 'bisaklat' && e.seat !== at.dealer) return 'Only the máno can win with the dealt hand.';
  if (e.method === 'bisaklat' && e.open.length) return 'A dealt hand has no open sets.';
  if (rules.joker.enabled && e.flipped === null) return 'Choose the tile that was flipped as the joker.';
  if (need > 0) return `${need} more ${need === 1 ? 'tile' : 'tiles'} to enter.`;
  if (need < 0) return `${-need} ${need === -1 ? 'tile' : 'tiles'} too many.`;
  const over = [...copiesUsed(e, rules)].find(([, n]) => n > 4);
  if (over) return `There are only four of ${kindInfo(over[0]).name}.`;
  if (e.winning === null || !e.hand.includes(e.winning)) return 'Tap the winning tile.';
  return null;
}

function factsOf(e: WinEntry, rules: RulesConfig, at: TableContext): WinFacts {
  const ctx = ctxFor(rules);
  // Any copy of a kind will do: the scorer reads kinds, and ids only have to be different.
  const next = new Map<Kind, number>();
  const take = (k: Kind): TileId => {
    const n = next.get(k) ?? 0;
    next.set(k, n + 1);
    return ctx.tiles.idsByKind[k]![n]!;
  };
  const melds: Meld[] = e.open.map((s) => ({ type: s.type, tiles: kindsOfSet(s).map(take) }));
  const concealed = e.hand.map(take);
  const joker = rules.joker.enabled ? e.flipped : null;
  const wild = e.method === 'selfDraw' || e.method === 'bisaklat' || rules.joker.allowInDiscardWin;
  const isJoker = (k: Kind) => joker !== null && k === joker;
  const input: HandInput = {
    naturals: e.hand.filter((k) => !(wild && isJoker(k))),
    jokers: wild ? e.hand.filter(isJoker).length : 0,
    exposed: melds.map((m) => ({ type: m.type, kinds: m.tiles.map((t) => kindOf(ctx, t)) })),
    ...(joker !== null ? { jokerKind: joker } : {}),
  };
  const winning = e.winning!;
  return {
    seat: e.seat,
    method: e.method,
    ...(e.from !== undefined ? { from: e.from } : {}),
    winningTile: concealed[e.hand.lastIndexOf(winning)]!,
    winningKind: winning,
    winningTileIsJoker: isJoker(winning),
    concealed,
    melds,
    flowers: e.flowers,
    everHadFlower: e.flowers > 0,
    jokersEnabled: rules.joker.enabled,
    jokersHeld: e.hand.filter(isJoker).length,
    dealer: at.dealer,
    dealerStreak: at.dealerStreak,
    tableDiscards: e.early ? 0 : Number.MAX_SAFE_INTEGER,
    doubles: at.doubles && rules.scoring.doublesRule,
    visibleOfWinningKind: e.lastCopy ? 3 : 0,
    readings: winningReadings(input, ctx.solver),
  };
}

export type Scored = { ok: true; score: WinScore } | { ok: false; reason: string };

/** The best-paying way to count the hand under the table's rules, or why it does not count. */
export function scoreEntry(e: WinEntry, rules: RulesConfig, at: TableContext): Scored {
  const gap = missing(e, rules, at);
  if (gap) return { ok: false, reason: gap };
  const facts = factsOf(e, rules, at);
  if (!facts.readings.length) return { ok: false, reason: 'These tiles do not make a winning hand: five báhay and a pair, or seven pairs and a báhay.' };
  const score = evaluateWin(facts, rules);
  if (handOwnValue(score, rules) < rules.scoring.minHandValue) return { ok: false, reason: 'This hand is complete, but it is worth less than this table’s minimum.' };
  return { ok: true, score };
}

/** A win whose value the table has already agreed, in quarter-units. */
export interface AgreedWin {
  seat: Seat;
  method: WinMethod;
  from?: Seat;
  value: number;
}

export function agreedScore(w: AgreedWin, rules: RulesConfig, at: TableContext): WinScore {
  const facts: WinFacts = {
    seat: w.seat, method: w.method, ...(w.from !== undefined ? { from: w.from } : {}), winningTile: 0, winningKind: 0, winningTileIsJoker: false, concealed: [], melds: [], flowers: 0, everHadFlower: false,
    jokersEnabled: rules.joker.enabled, jokersHeld: 0, dealer: at.dealer, dealerStreak: at.dealerStreak, tableDiscards: 0, doubles: at.doubles && rules.scoring.doublesRule, visibleOfWinningKind: 0, readings: [],
  };
  return { facts, reading: { shape: 'standard', sets: [], pairs: [], exposed: [] }, wait: 'none', ambitions: [], flowerBonus: 0, dealerBonus: 0, handValue: w.value, flatValue: 0, capped: false, jokersUsed: [] };
}
