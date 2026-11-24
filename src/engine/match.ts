// A match: several hands under one frozen ruleset, with balances and progression.
// The whole match is defined by seed + rules + actionLog. MatchState is plain JSON, so a snapshot
// restores exactly and replaying the log from the seed rebuilds the same state.

import type { RulesConfig } from '../rules/schema';
import type { Reading } from '../solver/solver';
import type { AmbitionHit, WaitType } from '../scoring/evaluate';
import { settleHand } from '../scoring/settle';
import type { TileId } from '../rules/tileset';
import { type Action, type HandEnd, type HandEvent, type HandState, type WinMethod, apply as applyHand, startHand } from './hand';
import { type HandOutcome, type MatchProgress, advance, initialProgress, jaiAlaiActive } from './progression';
import { type RngState, createRng, rngFromState } from './rng';
import { SEATS, type Seat, turnDistance } from './seating';
import { type FirstDealerResult, chooseFirstDealer, setupHand } from './setup';
import type { Payment } from './types';

export const MATCH_STATE_VERSION = 1;

export type MatchAction = Action | { type: 'nextHand' };

/** The scoring of one win, kept in the match history (and shown on the result screen). */
export interface ScoreSummary {
  seat: Seat;
  method: WinMethod;
  from?: Seat;
  winningTile: TileId;
  reading: Reading;
  wait: WaitType;
  ambitions: AmbitionHit[];
  flowerBonus: number;
  dealerBonus: number;
  handValue: number;
  flatValue: number;
  capped: boolean;
  jokersUsed: (number | null)[];
  jokersHeld: number;
}

export interface HandSummary {
  handNumber: number;
  dealer: Seat;
  dealerStreak: number;
  prevailingWind: number;
  result: HandEnd;
  scores: ScoreSummary[];
  /** Every payment of the hand: instants as they happened, then the win settlement (and any jai alai pot). */
  payments: Payment[];
}

export interface MatchState {
  version: number;
  seed: string;
  rules: RulesConfig;
  rng: RngState;
  firstDealer: FirstDealerResult;
  progress: MatchProgress;
  hand: HandState;
  balances: number[]; // q, always sums to zero
  history: HandSummary[];
  actionLog: MatchAction[];
  phase: 'playing' | 'handOver' | 'matchOver';
}

function applyPayments(balances: number[], payments: readonly Payment[]): void {
  for (const p of payments) {
    balances[p.from]! -= p.amount;
    balances[p.to]! += p.amount;
  }
}

function dealHand(rules: RulesConfig, progress: MatchProgress, rngState: RngState): { hand: HandState; rng: RngState } {
  const rng = rngFromState(rngState);
  const setup = setupHand({ rules, dealer: progress.dealer, rng });
  return { hand: startHand(setup, rules, progress.dealerStreak), rng: rng.state() };
}

export function createMatch(rules: RulesConfig, seed: string): MatchState {
  const rng = createRng(seed);
  const firstDealer = chooseFirstDealer(rules, rng);
  const progress = initialProgress(firstDealer.dealer);
  const dealt = dealHand(rules, progress, rng.state());
  const balances = [0, 0, 0, 0];
  applyPayments(balances, dealt.hand.ledger);
  return {
    version: MATCH_STATE_VERSION,
    seed,
    rules: structuredClone(rules),
    rng: dealt.rng,
    firstDealer,
    progress,
    hand: dealt.hand,
    balances,
    history: [],
    actionLog: [],
    phase: 'playing',
  };
}

export function outcomeOf(summary: Pick<HandSummary, 'result' | 'scores'>): HandOutcome {
  const result = summary.result;
  if (result.kind === 'draw') return { kind: 'draw' };
  const wins = [...result.wins];
  const from = wins[0]!.from;
  if (from !== undefined) wins.sort((a, b) => turnDistance(from, a.seat) - turnDistance(from, b.seat));
  const ambitionCounts = wins.map((w) => summary.scores.find((s) => s.seat === w.seat)?.ambitions.filter((a) => a.id !== 'base').length ?? 0);
  return {
    kind: 'win',
    winners: wins.map((w) => w.seat),
    selfDraw: wins.some((w) => w.method === 'selfDraw' || w.method === 'bisaklat'),
    ambitionCounts,
  };
}

export interface MatchApplyResult {
  match: MatchState;
  events: HandEvent[];
}

export function applyMatchAction(m: MatchState, action: MatchAction): MatchApplyResult {
  // Copy-on-write: the hand is replaced by the reducer's own copy and the growing logs are
  // extended, never deep-cloned, so long matches stay fast.
  const next: MatchState = {
    ...m,
    balances: [...m.balances],
    history: [...m.history],
    actionLog: [...m.actionLog, action],
  };

  if (action.type === 'nextHand') {
    if (m.phase !== 'handOver') throw new Error('nextHand is only possible between hands');
    const last = m.history[m.history.length - 1]!;
    const adv = advance(m.progress, outcomeOf(last), m.rules);
    if (adv.jaiAlaiWinner !== null && jaiAlaiActive(m.rules) && m.rules.jaiAlai.potValue > 0) {
      const to = adv.jaiAlaiWinner;
      const pot: Payment[] = SEATS.filter((s) => s !== to).map((from) => ({ from, to, amount: m.rules.jaiAlai.potValue, reason: 'jaiAlai' }));
      applyPayments(next.balances, pot);
      next.history[next.history.length - 1] = { ...last, payments: [...last.payments, ...pot] };
    }
    next.progress = adv.next;
    if (adv.next.finished) {
      next.phase = 'matchOver';
      return { match: next, events: [] };
    }
    const dealt = dealHand(m.rules, adv.next, m.rng);
    next.hand = dealt.hand;
    next.rng = dealt.rng;
    applyPayments(next.balances, dealt.hand.ledger);
    next.phase = 'playing';
    return { match: next, events: [] };
  }

  if (m.phase !== 'playing') throw new Error(`No hand in progress (phase ${m.phase})`);
  const before = m.hand.ledger.length;
  const { state, events } = applyHand(m.hand, m.rules, action);
  next.hand = state;
  applyPayments(next.balances, state.ledger.slice(before));

  if (state.step === 'ended') {
    const settlement = settleHand(state, m.rules);
    applyPayments(next.balances, settlement.payments);
    next.history.push({
      handNumber: m.progress.handNumber,
      dealer: state.dealer,
      dealerStreak: state.dealerStreak,
      prevailingWind: m.progress.prevailingWind,
      result: state.result!,
      scores: settlement.scores.map((sc) => {
        const summary: ScoreSummary = {
          seat: sc.facts.seat,
          method: sc.facts.method,
          winningTile: sc.facts.winningTile,
          reading: sc.reading,
          wait: sc.wait,
          ambitions: sc.ambitions,
          flowerBonus: sc.flowerBonus,
          dealerBonus: sc.dealerBonus,
          handValue: sc.handValue,
          flatValue: sc.flatValue,
          capped: sc.capped,
          jokersUsed: sc.jokersUsed,
          jokersHeld: sc.facts.jokersHeld,
        };
        if (sc.facts.from !== undefined) summary.from = sc.facts.from;
        return summary;
      }),
      payments: [...state.ledger, ...settlement.payments],
    });
    next.phase = 'handOver';
  }
  return { match: next, events };
}

/** Rebuild a match from its seed and action log. */
export function replayMatch(rules: RulesConfig, seed: string, actions: readonly MatchAction[]): MatchState {
  let m = createMatch(rules, seed);
  for (const a of actions) m = applyMatchAction(m, a).match;
  return m;
}
