// Player statistics, built from finished hands and games (docs/ARCHITECTURE.md §10). Pure
// functions over a plain JSON record; the app calls updateStats after every save. Each session is
// counted once: hands already recorded for a session are skipped, so reloading never double counts.

import type { Difficulty } from '../ai';
import type { HandSummary } from '../engine/match';
import type { AmbitionId } from '../rules/schema';
import type { GameSession } from '../persistence/session';
import { type KeyValueStore, STORAGE_KEYS } from '../persistence/storage';

export const STATS_KEY = STORAGE_KEYS.stats;
const HUMAN = 0;

export interface BestHand {
  handValue: number;
  ambitions: string[];
  method: string;
  rules: string;
  date: string;
}

export interface Stats {
  version: 1;
  games: { completed: number; won: number; totalNetQ: number; totalDurationMs: number; timedGames: number };
  hands: {
    played: number;
    wins: number;
    selfDraws: number;
    discardWins: number;
    dealIns: number;
    draws: number;
    totalNetQ: number;
    totalWinValue: number;
    dealerHands: number;
    dealerWins: number;
    longestDealerStreak: number;
    winsWithJoker: number;
    jokersInWins: number;
  };
  bestHand: BestHand | null;
  patterns: Partial<Record<AmbitionId, number>>;
  opponents: Record<Difficulty, { hands: number; wins: number; netQ: number }>;
  current: { key: string; hands: number; gameRecorded: boolean } | null;
}

export function emptyStats(): Stats {
  return {
    version: 1,
    games: { completed: 0, won: 0, totalNetQ: 0, totalDurationMs: 0, timedGames: 0 },
    hands: {
      played: 0, wins: 0, selfDraws: 0, discardWins: 0, dealIns: 0, draws: 0, totalNetQ: 0, totalWinValue: 0,
      dealerHands: 0, dealerWins: 0, longestDealerStreak: 0, winsWithJoker: 0, jokersInWins: 0,
    },
    bestHand: null,
    patterns: {},
    opponents: { easy: { hands: 0, wins: 0, netQ: 0 }, medium: { hands: 0, wins: 0, netQ: 0 }, hard: { hands: 0, wins: 0, netQ: 0 } },
    current: null,
  };
}

export const sessionKey = (s: GameSession): string => `${s.match.seed}|${s.startedAt}`;

const net = (summary: HandSummary, seat: number) =>
  summary.payments.reduce((n, p) => n + (p.to === seat ? p.amount : 0) - (p.from === seat ? p.amount : 0), 0);

function recordHand(st: Stats, s: GameSession, summary: HandSummary, now: Date): void {
  const h = st.hands;
  h.played++;
  h.totalNetQ += net(summary, HUMAN);
  if (summary.dealer === HUMAN) {
    h.dealerHands++;
    h.longestDealerStreak = Math.max(h.longestDealerStreak, summary.dealerStreak + 1);
  }
  for (let seat = 1; seat < 4; seat++) {
    const o = st.opponents[s.levels[seat]!];
    o.hands++;
    o.netQ += net(summary, seat);
  }
  if (summary.result.kind === 'draw') {
    h.draws++;
    return;
  }
  for (const w of summary.result.wins) {
    if (w.seat !== HUMAN) {
      st.opponents[s.levels[w.seat]!].wins++;
      if (w.from === HUMAN) h.dealIns++;
      continue;
    }
    const sc = summary.scores.find((x) => x.seat === HUMAN);
    h.wins++;
    if (w.method === 'selfDraw' || w.method === 'bisaklat') h.selfDraws++;
    else h.discardWins++;
    if (summary.dealer === HUMAN) h.dealerWins++;
    if (!sc) continue;
    h.totalWinValue += sc.handValue;
    if (sc.jokersHeld > 0) {
      h.winsWithJoker++;
      h.jokersInWins += sc.jokersHeld;
    }
    for (const a of sc.ambitions) if (a.id !== 'base') st.patterns[a.id] = (st.patterns[a.id] ?? 0) + 1;
    if (!st.bestHand || sc.handValue > st.bestHand.handValue) {
      st.bestHand = { handValue: sc.handValue, ambitions: sc.ambitions.map((a) => a.label), method: w.method, rules: s.match.rules.name, date: now.toISOString() };
    }
  }
}

/** Fold any newly finished hands (and a finished game) of this session into the stats. */
export function updateStats(prev: Stats, s: GameSession, now = new Date()): Stats {
  const key = sessionKey(s);
  const current = prev.current?.key === key ? prev.current : { key, hands: 0, gameRecorded: false };
  const history = s.match.history;
  const gameOver = s.match.phase === 'matchOver';
  if (history.length <= current.hands && (!gameOver || current.gameRecorded)) return prev;

  const st: Stats = structuredClone(prev);
  for (let i = current.hands; i < history.length; i++) recordHand(st, s, history[i]!, now);
  st.current = { key, hands: history.length, gameRecorded: current.gameRecorded };

  if (gameOver && !current.gameRecorded) {
    const g = st.games;
    g.completed++;
    const mine = s.match.balances[HUMAN]!;
    if (mine >= Math.max(...s.match.balances)) g.won++;
    g.totalNetQ += mine;
    const started = Date.parse(s.startedAt);
    if (Number.isFinite(started)) {
      g.totalDurationMs += Math.max(0, now.getTime() - started);
      g.timedGames++;
    }
    st.current.gameRecorded = true;
  }
  return st;
}

export function loadStats(store: KeyValueStore): Stats {
  try {
    const raw = JSON.parse(store.get(STATS_KEY) ?? 'null') as Stats | null;
    if (raw && raw.version === 1 && raw.hands && raw.games && raw.opponents) return { ...emptyStats(), ...raw };
  } catch {
    /* fall through */
  }
  return emptyStats();
}

export function saveStats(store: KeyValueStore, s: Stats): void {
  store.set(STATS_KEY, JSON.stringify(s));
}

/** Derived figures for the dashboard. */
export function summarize(st: Stats) {
  const h = st.hands;
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);
  return {
    gamesCompleted: st.games.completed,
    gamesWon: st.games.won,
    gameWinRate: pct(st.games.won, st.games.completed),
    handsPlayed: h.played,
    handWinRate: pct(h.wins, h.played),
    selfDrawShare: pct(h.selfDraws, h.wins),
    discardWins: h.discardWins,
    dealInRate: pct(h.dealIns, h.played),
    avgNetPerHand: h.played ? h.totalNetQ / h.played : null,
    avgNetPerGame: st.games.completed ? st.games.totalNetQ / st.games.completed : null,
    avgWinValue: h.wins ? h.totalWinValue / h.wins : null,
    jokerWinShare: pct(h.winsWithJoker, h.wins),
    avgJokersPerJokerWin: h.winsWithJoker ? h.jokersInWins / h.winsWithJoker : null,
    dealerWinRate: pct(h.dealerWins, h.dealerHands),
    longestDealerStreak: h.longestDealerStreak,
    avgGameMinutes: st.games.timedGames ? st.games.totalDurationMs / st.games.timedGames / 60000 : null,
    draws: h.draws,
  };
}
