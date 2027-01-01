// The player's practice record: how often they chose like the coach, mistakes to play again, and the daily problems.
// Pure functions over one plain object, saved on the device. Results of hands stay in stats/stats.ts.

import type { PlayerView } from '../engine/view';
import { type KeyValueStore, STORAGE_KEYS } from '../persistence/storage';
import { RULES_SCHEMA_VERSION, type RulesConfig } from '../rules/schema';
import { type TileId, buildTileSet } from '../rules/tileset';
import { validateRules } from '../rules/validate';
import { DAILY_SIZE } from './drills';
import type { Point, Reason, Review } from './review';

export interface Mistake {
  id: string;
  view: PlayerView;
  rules: RulesConfig;
  /** what was thrown */
  tile: TileId;
  /** right answers in a row since */
  step: number;
  due: string;
}

export type Habit = Reason | 'claimedTooSoon' | 'passedTooOften';

export interface Progress {
  v: 1;
  /** [decisions, agreed or close] for each hand, oldest first */
  recent: [number, number][];
  habits: Partial<Record<Habit, number>>;
  mistakes: Mistake[];
  daily: { day: string | null; answers: boolean[]; streak: number; best: number; last: string | null };
  /** the last hand counted, so that closing and reopening on a result never counts it twice */
  lastHand: string | null;
}

export const emptyProgress = (): Progress => ({ v: 1, recent: [], habits: {}, mistakes: [], daily: { day: null, answers: [], streak: 0, best: 0, last: null }, lastHand: null });

const RECENT = 60;
const KEEP = 40;
const PER_HAND = 2;
const WORTH = 15; // smaller mistakes are not worth playing again
const WAIT = [1, 3, 7]; // days until a mistake comes back after each right answer; then it is learned
const HABITS: Habit[] = ['slower', 'fewerWinning', 'fewerUseful', 'riskier', 'value', 'claimedTooSoon', 'passedTooOften'];

const two = (n: number) => String(n).padStart(2, '0');
/** Local calendar day, "2027-01-01". */
export const dayKey = (d = new Date()): string => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day: string, n: number): string => new Date(utc(day) + n * 864e5).toISOString().slice(0, 10);

const habitOf = (p: Point): Habit | null => (p.kind === 'discard' ? p.reason : p.kind === 'claim' ? (p.did === 'pass' ? 'passedTooOften' : 'claimedTooSoon') : null);

/** Adds a reviewed hand once. */
export function addHand(s: Progress, hand: { key: string; review: Review; rules: RulesConfig; day: string }): Progress {
  const { key, review, rules, day } = hand;
  if (s.lastHand === key) return s;
  const habits = { ...s.habits };
  for (const p of review.points) {
    const h = habitOf(p);
    if (h) habits[h] = (habits[h] ?? 0) + 1;
  }
  const fresh = review.points
    .flatMap((p) => (p.kind === 'discard' && p.gap >= WORTH ? [p] : []))
    .sort((a, b) => b.gap - a.gap)
    .slice(0, PER_HAND)
    .map((p): Mistake => ({ id: `${key}:${p.turn}`, view: p.view, rules, tile: p.tile, step: 0, due: day }));
  return {
    ...s, lastHand: key, habits,
    recent: review.decisions ? [...s.recent, [review.decisions, review.agreed + review.close] as [number, number]].slice(-RECENT) : s.recent,
    mistakes: [...s.mistakes, ...fresh].slice(-KEEP), // the newest ones show how you play now
  };
}

/** Mistakes to play again today, oldest due first. */
export const dueMistakes = (s: Progress, day: string): Mistake[] => s.mistakes.filter((m) => m.due <= day).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));

/** A right answer sends a mistake further away and, after the last wait, out of the list. A wrong one starts it over tomorrow. */
export function answerMistake(s: Progress, id: string, right: boolean, day: string): Progress {
  return {
    ...s,
    mistakes: s.mistakes.flatMap((m) => {
      if (m.id !== id) return [m];
      if (!right) return [{ ...m, step: 0, due: addDays(day, 1) }];
      const wait = WAIT[m.step];
      return wait === undefined ? [] : [{ ...m, step: m.step + 1, due: addDays(day, wait) }];
    }),
  };
}

export const todaysAnswers = (s: Progress, day: string): boolean[] => (s.daily.day === day ? s.daily.answers : []);

/** Days in a row with the daily problems finished. It still stands today until the day is over. */
export const currentStreak = (s: Progress, day: string): number => (s.daily.last === day || s.daily.last === addDays(day, -1) ? s.daily.streak : 0);

/** The answer to today's next problem. Finishing the set, right or wrong, keeps the streak. */
export function answerDaily(s: Progress, right: boolean, day: string, size = DAILY_SIZE): Progress {
  const answers = [...todaysAnswers(s, day), right];
  if (answers.length > size) return s;
  const daily = { ...s.daily, day, answers };
  if (answers.length === size && s.daily.last !== day) {
    daily.streak = currentStreak(s, day) + 1;
    daily.best = Math.max(s.daily.best, daily.streak);
    daily.last = day;
  }
  return { ...s, daily };
}

/** What the record says. The change compares the last 10 hands with the 10 before. */
export function insights(s: Progress): { agreement: number | null; change: number | null; habit: Habit | null } {
  const rate = (rows: [number, number][]) => {
    const d = rows.reduce((a, r) => a + r[0], 0);
    return d ? rows.reduce((a, r) => a + r[1], 0) / d : null;
  };
  const before = s.recent.slice(-20, -10), now = rate(s.recent.slice(-10)), then = before.length === 10 ? rate(before) : null;
  const rows = (Object.entries(s.habits) as [Habit, number][]).sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((a, r) => a + r[1], 0);
  return { agreement: now, change: now !== null && then !== null ? now - then : null, habit: total >= 8 ? rows[0]![0] : null }; // a habit takes more than a hand or two
}

/** True when a saved value is a discard decision that could come from a real table. Saves are untrusted input. */
function isPosition(v: PlayerView, rules: RulesConfig): boolean {
  const set = buildTileSet(rules);
  const ids = (x: unknown): x is TileId[] => Array.isArray(x) && x.every((t) => Number.isInteger(t) && t >= 0 && t < set.size);
  const seats = [0, 1, 2, 3];
  if (!v || v.step !== 'turn' || !seats.includes(v.seat) || !seats.includes(v.dealer) || !Array.isArray(v.seatWinds) || v.seatWinds.length !== 4) return false;
  if (!Array.isArray(v.players) || v.players.length !== 4 || !ids(v.jokerIds) || (v.jokerIndicator !== undefined && !ids([v.jokerIndicator]))) return false;
  const meldOk = (m: { type?: unknown; tiles?: unknown }) => !!m && typeof m.type === 'string' && ids(m.tiles) && m.tiles.length <= 4;
  if (!v.players.every((p) => p && ids(p.discards) && ids(p.flowers) && Array.isArray(p.melds) && p.melds.every(meldOk))) return false;
  const me = v.myHand;
  if (!me || !ids(me.concealed) || !Array.isArray(me.melds) || !me.melds.every(meldOk) || me.concealed.length + 3 * me.melds.length !== 17) return false;
  const seen = [...me.concealed, ...v.players.flatMap((p, i) => [...p.discards, ...p.flowers, ...(i === v.seat ? me.melds : p.melds).flatMap((m) => m.tiles)])];
  return new Set(seen).size === seen.length && Number.isInteger(v.wallDrawable) && Number.isInteger(v.tableDiscards);
}

/** Reads a saved record. Anything that does not fit is dropped; the rest is kept. */
export function parseProgress(json: string | null): Progress {
  const out = emptyProgress();
  let d: Partial<Progress> | null;
  try {
    d = JSON.parse(json ?? 'null') as Partial<Progress> | null;
  } catch {
    return out;
  }
  if (!d || typeof d !== 'object' || d.v !== 1) return out;
  const n = (x: unknown) => (Number.isInteger(x) && (x as number) >= 0 ? (x as number) : 0);
  const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && Number.isFinite(utc(x));
  const list = <T,>(x: T[] | undefined): T[] => (Array.isArray(x) ? x : []);
  out.recent = list(d.recent).filter((r) => Array.isArray(r) && r.length === 2 && n(r[0]) > 0 && Number.isInteger(r[1]) && r[1] >= 0 && r[1] <= r[0]).slice(-RECENT);
  for (const h of HABITS) if (n(d.habits?.[h])) out.habits[h] = d.habits![h]!;
  out.mistakes = list(d.mistakes).filter((m) => {
    try {
      return typeof m.id === 'string' && isDay(m.due) && n(m.step) === m.step && m.step <= WAIT.length && m.rules?.schemaVersion === RULES_SCHEMA_VERSION
        && validateRules(m.rules).errors.length === 0 && isPosition(m.view, m.rules) && m.view.myHand.concealed.includes(m.tile);
    } catch {
      return false;
    }
  }).slice(-KEEP);
  const q = d.daily;
  out.daily = {
    day: isDay(q?.day) ? q.day : null, answers: isDay(q?.day) ? list(q.answers).filter((a) => typeof a === 'boolean').slice(0, DAILY_SIZE) : [],
    streak: n(q?.streak), best: n(q?.best), last: isDay(q?.last) ? q.last : null,
  };
  out.lastHand = typeof d.lastHand === 'string' ? d.lastHand.slice(0, 80) : null;
  return out;
}

export const loadProgress = (store: KeyValueStore): Progress => parseProgress(store.get(STORAGE_KEYS.practice));
export const saveProgress = (store: KeyValueStore, s: Progress): void => store.set(STORAGE_KEYS.practice, JSON.stringify(s));
