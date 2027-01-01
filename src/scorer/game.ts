// The score of a game played with real tiles: four names, a ruleset, and the hands in order. Balances, the máno, the round
// and the jai alai pot are never stored; they are worked out from the hands each time, with the same progression and
// payment rules as a game in the app. So taking back a hand is removing it from the list.

import { instantPayments } from '../engine/instants';
import { type MatchProgress, advance, initialProgress, jaiAlaiActive } from '../engine/progression';
import { SEATS, type Seat } from '../engine/seating';
import type { Payment } from '../engine/types';
import { type KeyValueStore, STORAGE_KEYS } from '../persistence/storage';
import { customizeRules } from '../rules/merge';
import { type InstantId, RULES_SCHEMA_VERSION, type RulesConfig } from '../rules/schema';
import { validateRules } from '../rules/validate';
import type { WinScore } from '../scoring/evaluate';
import { winPayments } from '../scoring/payments';
import { type AgreedWin, type TableContext, type WinEntry, agreedScore, scoreEntry } from './win';

export interface InstantEntry {
  reason: InstantId;
  to: Seat;
  /** Only where the discarder alone pays for a kang. */
  from?: Seat;
}

export type WinRecord = { tiles: WinEntry } | { agreed: AgreedWin };

export interface TableHand {
  instants: InstantEntry[];
  doubles: boolean;
  /** Empty for a draw. */
  wins: WinRecord[];
}

export interface TableGame {
  v: 1;
  names: string[];
  rules: RulesConfig;
  firstDealer: Seat;
  hands: TableHand[];
  /** Paid already in the hand being played. */
  pending: InstantEntry[];
}

export interface HandResult {
  dealer: Seat;
  wind: MatchProgress['prevailingWind'];
  scores: WinScore[];
  payments: Payment[];
  net: number[];
}

export interface TableState {
  progress: MatchProgress;
  balances: number[];
  hands: HandResult[];
}

/** The chosen rules for an evening with no fixed end: the game stops when the players stop. */
export function openEnded(rules: RulesConfig): RulesConfig {
  return customizeRules(rules, { match: { length: 'hands', hands: 10_000 }, jaiAlai: { sidePot: jaiAlaiActive(rules) } }, { id: rules.id, name: rules.name, description: rules.description });
}

export const newGame = (names: readonly string[], rules: RulesConfig, firstDealer: Seat): TableGame => ({
  v: 1, names: SEATS.map((s) => names[s]?.trim().slice(0, 20) || `Player ${s + 1}`), rules: openEnded(rules), firstDealer, hands: [], pending: [],
});

const contextOf = (p: MatchProgress, doubles: boolean): TableContext => ({ dealer: p.dealer, dealerStreak: p.dealerStreak, doubles });
export const instantPays = (i: InstantEntry, rules: RulesConfig, doubles: boolean): Payment[] =>
  instantPayments(rules, i.reason, i.to, doubles && rules.scoring.doublesRule, i.reason === 'kang' && rules.kang.claimedPaidBy === 'discarder' && i.from !== undefined ? [i.from] : undefined);

/** Who pays whom for one hand, before it is recorded. Throws if a win in it does not count. */
export function settle(h: TableHand, rules: RulesConfig, p: MatchProgress): { scores: WinScore[]; payments: Payment[] } {
  const at = contextOf(p, h.doubles);
  const scores = h.wins.map((w) => {
    if ('agreed' in w) return agreedScore(w.agreed, rules, at);
    const r = scoreEntry(w.tiles, rules, at);
    if (!r.ok) throw new Error(r.reason);
    return r.score;
  });
  return { scores, payments: [...h.instants.flatMap((i) => instantPays(i, rules, h.doubles)), ...scores.flatMap((s) => winPayments(s, rules))] };
}

export function stateOf(g: TableGame): TableState {
  let progress = initialProgress(g.firstDealer);
  const balances = [0, 0, 0, 0];
  const hands: HandResult[] = [];
  for (const h of g.hands) {
    const { scores, payments } = settle(h, g.rules, progress);
    const adv = advance(progress, scores.length
      ? { kind: 'win', winners: scores.map((s) => s.facts.seat), selfDraw: scores.some((s) => s.facts.method === 'selfDraw' || s.facts.method === 'bisaklat'), ambitionCounts: scores.map((s) => s.ambitions.filter((a) => a.id !== 'base').length) }
      : { kind: 'draw' }, g.rules);
    const pot = adv.jaiAlaiWinner;
    const all = [...payments, ...(pot !== null && g.rules.jaiAlai.potValue > 0 ? SEATS.filter((s) => s !== pot).map((from): Payment => ({ from, to: pot, amount: g.rules.jaiAlai.potValue, reason: 'jaiAlai' })) : [])];
    const net = netOf(all);
    net.forEach((n, s) => (balances[s]! += n));
    hands.push({ dealer: progress.dealer, wind: progress.prevailingWind, scores, payments: all, net });
    progress = adv.next;
  }
  netOf(g.pending.flatMap((i) => instantPays(i, g.rules, false))).forEach((n, s) => (balances[s]! += n));
  return { progress, balances, hands };
}

export const netOf = (payments: readonly Payment[]): number[] => SEATS.map((s) => payments.reduce((n, p) => n + (p.to === s ? p.amount : 0) - (p.from === s ? p.amount : 0), 0));

/** Adds a hand, with what was paid during it. A hand that does not count is refused, never half recorded. */
export function record(g: TableGame, wins: WinRecord[], doubles = false): TableGame {
  const next = { ...g, hands: [...g.hands, { instants: g.pending, doubles, wins }], pending: [] };
  stateOf(next);
  return next;
}
export const addInstant = (g: TableGame, i: InstantEntry): TableGame => ({ ...g, pending: [...g.pending, i] });
/** Takes back the last thing entered: a payment in the hand being played, or else the last hand. */
export function undo(g: TableGame): TableGame {
  if (g.pending.length) return { ...g, pending: g.pending.slice(0, -1) };
  const last = g.hands.at(-1);
  return last ? { ...g, hands: g.hands.slice(0, -1), pending: last.instants } : g;
}

/** What moves between players to bring everyone to zero, in as few payments as four people need. */
export function settleUp(balances: readonly number[]): { from: Seat; to: Seat; amount: number }[] {
  const left = [...balances];
  const out: { from: Seat; to: Seat; amount: number }[] = [];
  for (let guard = 0; guard < 4; guard++) {
    const to = SEATS.reduce<Seat>((a, b) => (left[b]! > left[a]! ? b : a), 0), from = SEATS.reduce<Seat>((a, b) => (left[b]! < left[a]! ? b : a), 0);
    const amount = Math.min(left[to]!, -left[from]!);
    if (amount <= 0) break;
    left[to]! -= amount;
    left[from]! += amount;
    out.push({ from, to, amount });
  }
  return out;
}

export function loadGame(store: KeyValueStore): TableGame | null {
  try {
    const g = JSON.parse(store.get(STORAGE_KEYS.table) ?? 'null') as TableGame | null;
    if (!g || g.v !== 1 || g.rules?.schemaVersion !== RULES_SCHEMA_VERSION || validateRules(g.rules).errors.length) return null;
    if (!Array.isArray(g.names) || g.names.length !== 4 || !g.names.every((n) => typeof n === 'string') || !SEATS.includes(g.firstDealer) || !Array.isArray(g.hands) || !Array.isArray(g.pending)) return null;
    stateOf(g); // every hand must still count
    return g;
  } catch {
    return null;
  }
}
export function saveGame(store: KeyValueStore, g: TableGame | null): void {
  if (g) store.set(STORAGE_KEYS.table, JSON.stringify(g));
  else store.remove(STORAGE_KEYS.table);
}
