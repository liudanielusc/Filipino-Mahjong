// A tournament night across several real tables: who sits where each round, what each table scored, and the standings.
// Seats are drawn so that people meet as many different opponents as possible. A table's result is either typed in, or kept
// hand by hand on the score sheet (src/scorer). Units only: nothing here handles money.

import { createRng } from '../engine/rng';
import { type KeyValueStore, STORAGE_KEYS } from '../persistence/storage';
import { RULES_SCHEMA_VERSION, type RulesConfig } from '../rules/schema';
import { validateRules } from '../rules/validate';
import { type TableGame, newGame, stateOf } from '../scorer/game';

export const MIN_PLAYERS = 8;
export const MAX_PLAYERS = 32;
export const MAX_ROUNDS = 8;
export const PLACE_POINTS = [4, 2, 1, 0] as const;

export interface Round {
  /** Player numbers by table, in turn order; the first is the first máno. */
  tables: number[][];
  /** Each table's final scores in quarter-units, in the same order; null while it plays. */
  results: (number[] | null)[];
  /** Score sheets of tables that are kept hand by hand. */
  sheets: (TableGame | null)[];
}
export interface Tourney {
  v: 1;
  name: string;
  players: string[];
  rules: RulesConfig;
  rounds: number;
  /** The last round seats the best four together, then the next four, and so on. */
  finals: boolean;
  seed: string;
  played: Round[];
}

export interface Setup { name: string; players: string[]; rules: RulesConfig; rounds: number; finals: boolean; seed: string }

/** What stops this night from starting, in words; null when it can. */
export function problem(s: Pick<Setup, 'players'>): string | null {
  const names = s.players.map((p) => p.trim()).filter(Boolean), n = names.length;
  const twice = names.find((x, i) => names.findIndex((y) => y.toLowerCase() === x.toLowerCase()) !== i);
  if (twice) return `${twice} is on the list twice. Add a last initial to tell them apart.`;
  if (n < MIN_PLAYERS) return `Enter at least ${MIN_PLAYERS} players. For one table, use the score sheet.`;
  if (n > MAX_PLAYERS) return `The most is ${MAX_PLAYERS} players.`;
  if (n % 4) return `Every table needs four. With ${n} players, add ${4 - (n % 4)} or leave out ${n % 4}.`;
  return null;
}

/** How often each pair has shared a table. */
export function meetings(rounds: readonly Pick<Round, 'tables'>[], n: number): number[][] {
  const met = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (const r of rounds) for (const t of r.tables) for (const a of t) for (const b of t) if (a !== b) met[a]![b]!++;
  return met;
}

/** One round's tables: the draw, out of many, with the fewest repeat meetings. Who starts as máno rotates. */
export function draw(seed: string, before: readonly Round[], n: number): number[][] {
  const rng = createRng(`${seed} round ${before.length + 1}`), met = meetings(before, n);
  // a third meeting is worse than two second ones
  const cost = (t: readonly number[]) => { let c = 0; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) c += met[t[i]!]![t[j]!]! ** 2; return c; };
  const started = (p: number) => before.filter((r) => r.tables.some((t) => t[0] === p)).length;
  let best: number[][] = [], low = Infinity;
  for (let attempt = 0; attempt < 30 && low > 0; attempt++) {
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = rng.int(i + 1); [order[i], order[j]] = [order[j]!, order[i]!]; }
    const tables = Array.from({ length: n / 4 }, (_, t) => order.slice(t * 4, t * 4 + 4));
    // swap two people at different tables for as long as that helps
    for (let better = true; better; ) {
      better = false;
      for (let a = 0; a < tables.length; a++) for (let b = a + 1; b < tables.length; b++) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const x = tables[a]!, y = tables[b]!, was = cost(x) + cost(y);
        if (!was) continue;
        [x[i], y[j]] = [y[j]!, x[i]!];
        if (cost(x) + cost(y) < was) better = true;
        else [x[i], y[j]] = [y[j]!, x[i]!];
      }
    }
    const total = tables.reduce((s, t) => s + cost(t), 0);
    if (total < low) { low = total; best = tables; }
  }
  return best.map((t) => firstMano(t, started));
}
/** Keeps the order around the table and turns it so that whoever started least often is máno first. */
function firstMano(t: number[], started: (p: number) => number): number[] {
  const least = Math.min(...t.map(started)), at = t.findIndex((p) => started(p) === least);
  return [...t.slice(at), ...t.slice(0, at)];
}

const openRound = (tables: number[][]): Round => ({ tables, results: tables.map(() => null), sheets: tables.map(() => null) });
export function start(s: Setup): Tourney {
  const players = s.players.map((p) => p.trim().slice(0, 20)).filter(Boolean);
  const why = problem({ players });
  if (why) throw new Error(why);
  const t: Tourney = { v: 1, name: s.name.trim().slice(0, 40) || 'Tournament night', players, rules: s.rules, rounds: Math.min(MAX_ROUNDS, Math.max(1, Math.round(s.rounds))), finals: s.finals, seed: s.seed, played: [] };
  return { ...t, played: [openRound(draw(t.seed, [], players.length))] };
}

export const roundDone = (r: Round): boolean => r.results.every((x) => x !== null);
export const isOver = (t: Tourney): boolean => t.played.length === t.rounds && roundDone(t.played[t.rounds - 1]!);
export const isFinal = (t: Tourney, round: number): boolean => t.finals && t.rounds > 1 && round === t.rounds - 1;

/** Draws the next round. Only when every table of this one has a result. */
export function nextRound(t: Tourney): Tourney {
  if (!roundDone(t.played.at(-1)!) || t.played.length >= t.rounds) return t;
  const n = t.players.length, before = t.played;
  const started = (p: number) => before.filter((r) => r.tables.some((x) => x[0] === p)).length;
  const tables = isFinal(t, before.length)
    ? Array.from({ length: n / 4 }, (_, i) => firstMano(standings(t).slice(i * 4, i * 4 + 4).map((r) => r.player), started))
    : draw(t.seed, before, n);
  return { ...t, played: [...before, openRound(tables)] };
}
/** Takes back a round that was drawn too early, as long as nothing in it has been entered. */
export const canUndraw = (t: Tourney): boolean => t.played.length > 1 && t.played.at(-1)!.results.every((x) => x === null) && t.played.at(-1)!.sheets.every((x) => x === null);
export const undraw = (t: Tourney): Tourney => (canUndraw(t) ? { ...t, played: t.played.slice(0, -1) } : t);

/** Why four typed scores can't be right; null when they can. */
export const scoreProblem = (scores: readonly number[]): string | null => {
  if (scores.length !== 4 || !scores.every((x) => Number.isInteger(x) && Math.abs(x) <= 1_000_000)) return 'Enter all four scores, in quarters such as -1.75.';
  const sum = scores.reduce((a, b) => a + b, 0);
  return sum ? `The four scores must add up to zero. They add up to ${sum / 4}.` : null;
};
const change = (t: Tourney, round: number, table: number, p: { result?: number[] | null; sheet?: TableGame | null }): Tourney => ({
  ...t,
  played: t.played.map((r, i) => (i !== round ? r : {
    ...r,
    results: p.result === undefined ? r.results : r.results.map((x, j) => (j === table ? p.result! : x)),
    sheets: p.sheet === undefined ? r.sheets : r.sheets.map((x, j) => (j === table ? p.sheet! : x)),
  })),
});
export function enter(t: Tourney, round: number, table: number, scores: number[] | null): Tourney {
  if (scores) { const why = scoreProblem(scores); if (why) throw new Error(why); }
  return change(t, round, table, { result: scores });
}
/** Opens, updates or (null) closes a table's score sheet. */
export const sheet = (t: Tourney, round: number, table: number, g: TableGame | null): Tourney => change(t, round, table, { sheet: g });
export const openSheet = (t: Tourney, round: number, table: number): TableGame => newGame(t.played[round]!.tables[table]!.map((p) => t.players[p]!), t.rules, 0);
/** Makes the sheet's balances the table's result. */
export function finishSheet(t: Tourney, round: number, table: number): Tourney {
  const g = t.played[round]?.sheets[table];
  return g ? enter(t, round, table, stateOf(g).balances) : t;
}

/** 4, 2, 1 and 0 for the places at a table; people level on score share the points of the places they fill. */
export const placePoints = (scores: readonly number[]): number[] => scores.map((s) => {
  const above = scores.filter((x) => x > s).length, level = scores.filter((x) => x === s).length;
  return PLACE_POINTS.slice(above, above + level).reduce<number>((a, b) => a + b, 0) / level;
});

export interface Standing { player: number; name: string; points: number; units: number; firsts: number; played: number; /** shared by people who cannot be told apart */ place: number }
/** By points, then by units won, then by tables won. */
export function standings(t: Tourney): Standing[] {
  const rows: Standing[] = t.players.map((name, player) => ({ player, name, points: 0, units: 0, firsts: 0, played: 0, place: 0 }));
  for (const r of t.played) r.tables.forEach((ps, i) => {
    const scores = r.results[i];
    if (!scores) return;
    const pts = placePoints(scores), top = Math.max(...scores);
    ps.forEach((p, j) => { const x = rows[p]!; x.points += pts[j]!; x.units += scores[j]!; x.played++; if (scores[j] === top) x.firsts++; });
  });
  const order = (a: Standing, b: Standing) => b.points - a.points || b.units - a.units || b.firsts - a.firsts;
  rows.sort((a, b) => order(a, b) || a.player - b.player);
  rows.forEach((r, i) => { r.place = i && order(rows[i - 1]!, r) === 0 ? rows[i - 1]!.place : i + 1; });
  return rows;
}

const signed = (q: number) => `${q > 0 ? '+' : ''}${q / 4}`;
/** The standings or a round's seats as plain text, to paste into a group chat. */
export function asText(t: Tourney, what: 'standings' | 'seats'): string {
  const n = t.played.length;
  if (what === 'seats') return [`${t.name}, round ${n} of ${t.rounds}`, ...t.played[n - 1]!.tables.map((ps, i) => `Table ${i + 1}: ${ps.map((p) => t.players[p]).join(', ')}`)].join('\n');
  return [`${t.name}, ${isOver(t) ? 'final standings' : `after round ${roundDone(t.played[n - 1]!) ? n : n - 1}`}`, ...standings(t).map((r) => `${r.place}. ${r.name}: ${Math.round(r.points * 10) / 10} points, ${signed(r.units)}`)].join('\n');
}

export function loadTourney(store: KeyValueStore): Tourney | null {
  try {
    const t = JSON.parse(store.get(STORAGE_KEYS.tourney) ?? 'null') as Tourney | null;
    if (!t || t.v !== 1 || t.rules?.schemaVersion !== RULES_SCHEMA_VERSION || validateRules(t.rules).errors.length) return null;
    if (typeof t.name !== 'string' || typeof t.seed !== 'string' || typeof t.finals !== 'boolean' || !Array.isArray(t.players) || !t.players.every((p) => typeof p === 'string') || problem(t)) return null;
    const n = t.players.length;
    if (!Number.isInteger(t.rounds) || t.rounds < 1 || t.rounds > MAX_ROUNDS || !Array.isArray(t.played) || !t.played.length || t.played.length > t.rounds) return null;
    for (const r of t.played) {
      // everyone sits exactly once, and what was entered still adds up
      if (r.tables.length !== n / 4 || r.results.length !== n / 4 || r.sheets.length !== n / 4 || r.tables.some((x) => x.length !== 4)) return null;
      if ([...r.tables.flat()].sort((a, b) => a - b).some((p, i) => p !== i)) return null;
      if (r.results.some((x) => x !== null && scoreProblem(x))) return null;
      r.sheets.forEach((g) => g && stateOf(g));
    }
    return t;
  } catch {
    return null;
  }
}
export function saveTourney(store: KeyValueStore, t: Tourney | null): void {
  if (t) store.set(STORAGE_KEYS.tourney, JSON.stringify(t));
  else store.remove(STORAGE_KEYS.tourney);
}
