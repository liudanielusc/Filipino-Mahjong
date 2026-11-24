// Match-level progression (docs/RULES.md §4): dealer retention and rotation, dealer streak,
// prevailing wind, jai alai markers and game end. Pure functions with no hand-level knowledge,
// so they can be tested on their own.
//
// `rotation` counts how many times the deal has passed to a new máno. With counter-clockwise
// rotation the prevailing wind is floor(rotation / 4): East for the first four mános, then South…
// A retained deal (連莊) does not advance rotation, so rounds cannot skip or repeat.

import type { RulesConfig } from '../rules/schema';
import { type Seat, type Wind, nextSeat } from './seating';

export interface MatchProgress {
  dealer: Seat;
  /** Consecutive hands the current máno has kept the deal (0 on a fresh deal). */
  dealerStreak: number;
  rotation: number;
  prevailingWind: Wind;
  /** 1-based number of the hand about to be played (or just played, once finished). */
  handNumber: number;
  handsPlayed: number;
  jaiAlai: { markers: number[]; potsWon: number[] };
  finished: boolean;
}

export type HandOutcome =
  | {
      kind: 'win';
      /** Winners in head-bump order (nearest to the discarder first). One unless multipleWin is 'all'. */
      winners: Seat[];
      selfDraw: boolean;
      /** Ambitions scored by each winner, for jai alai markers (same order as winners). */
      ambitionCounts?: number[];
    }
  | { kind: 'draw' };

export interface AdvanceResult {
  next: MatchProgress;
  dealerRetained: boolean;
  windAdvanced: boolean;
  /** Seat that completed a jai alai pot on this hand, if any. */
  jaiAlaiWinner: Seat | null;
}

const ROTATIONS_FOR_LENGTH = { east: 4, eastSouth: 8, full: 16 } as const;

export function initialProgress(dealer: Seat): MatchProgress {
  return {
    dealer,
    dealerStreak: 0,
    rotation: 0,
    prevailingWind: 0,
    handNumber: 1,
    handsPlayed: 0,
    jaiAlai: { markers: [0, 0, 0, 0], potsWon: [0, 0, 0, 0] },
    finished: false,
  };
}

export const jaiAlaiActive = (rules: RulesConfig): boolean => rules.match.length === 'jaiAlai' || rules.jaiAlai.sidePot;

export function windForRotation(rotation: number): Wind {
  return (Math.floor(rotation / 4) % 4) as Wind;
}

/** 1..4: which máno of the current wind round is dealing. */
export const handInRound = (p: Pick<MatchProgress, 'rotation'>): number => (p.rotation % 4) + 1;

export function advance(progress: MatchProgress, outcome: HandOutcome, rules: RulesConfig): AdvanceResult {
  if (progress.finished) throw new Error('The match is already over');
  if (outcome.kind === 'win' && outcome.winners.length === 0) throw new Error('A win needs at least one winner');
  if (outcome.kind === 'win' && outcome.winners.length > 1 && rules.claims.multipleWin !== 'all') {
    throw new Error('Multiple winners are only possible with multipleWin = "all"');
  }

  const dealer = progress.dealer;
  const dealerWon = outcome.kind === 'win' && outcome.winners.includes(dealer);
  const retained = outcome.kind === 'win' ? dealerWon && rules.dealer.retainOnWin : rules.dealer.retainOnDraw;

  let nextDealer = dealer;
  let rotation = progress.rotation;
  if (!retained) {
    if (rules.dealer.rotation === 'winnerDeals' && outcome.kind === 'win') {
      nextDealer = outcome.winners[0]!;
    } else {
      nextDealer = nextSeat(dealer);
    }
    if (nextDealer !== dealer) rotation += 1;
  }

  // Jai alai markers.
  const markers = [...progress.jaiAlai.markers];
  const potsWon = [...progress.jaiAlai.potsWon];
  let jaiAlaiWinner: Seat | null = null;
  if (jaiAlaiActive(rules) && outcome.kind === 'win') {
    const ja = rules.jaiAlai;
    outcome.winners.forEach((seat, i) => {
      markers[seat]! += ja.markersPerWin + (outcome.selfDraw ? ja.markersPerBunot : 0) + (outcome.ambitionCounts?.[i] ?? 0) * ja.markersPerAmbition;
    });
    for (const seat of outcome.winners) {
      if (markers[seat]! >= ja.target) {
        jaiAlaiWinner = seat;
        break;
      }
    }
    if (jaiAlaiWinner !== null) {
      const carry = ja.carryOver ? markers[jaiAlaiWinner]! - ja.target : 0;
      for (let s = 0; s < 4; s++) markers[s] = 0;
      markers[jaiAlaiWinner] = carry;
      potsWon[jaiAlaiWinner]! += 1;
    }
  }

  const handsPlayed = progress.handsPlayed + 1;
  const finished = isFinished(rules, rotation, handsPlayed, jaiAlaiWinner);
  // A finished match keeps showing the wind of its last hand rather than a round never played.
  const prevailingWind = finished ? progress.prevailingWind : windForRotation(rotation);

  const next: MatchProgress = {
    dealer: nextDealer,
    dealerStreak: retained ? progress.dealerStreak + 1 : 0,
    rotation,
    prevailingWind,
    handNumber: finished ? progress.handNumber : progress.handNumber + 1,
    handsPlayed,
    jaiAlai: { markers, potsWon },
    finished,
  };
  return { next, dealerRetained: retained, windAdvanced: prevailingWind !== progress.prevailingWind, jaiAlaiWinner };
}

function isFinished(rules: RulesConfig, rotation: number, handsPlayed: number, jaiAlaiWinner: Seat | null): boolean {
  switch (rules.match.length) {
    case 'east':
    case 'eastSouth':
    case 'full':
      return rotation >= ROTATIONS_FOR_LENGTH[rules.match.length];
    case 'hands':
      return handsPlayed >= rules.match.hands;
    case 'jaiAlai':
      return jaiAlaiWinner !== null;
  }
}

/** E.g. "East round · hand 2 of 4 · máno streak 1". */
export function describeProgress(p: MatchProgress, rules: RulesConfig): string {
  const wind = ['East', 'South', 'West', 'North'][p.prevailingWind];
  const parts =
    rules.match.length === 'hands' || rules.match.length === 'jaiAlai'
      ? [`Hand ${p.handNumber}${rules.match.length === 'hands' ? ` of ${rules.match.hands}` : ''}`]
      : [`${wind} round`, `hand ${handInRound(p)} of 4`];
  if (p.dealerStreak > 0) parts.push(`máno streak ${p.dealerStreak}`);
  return parts.join(' · ');
}
