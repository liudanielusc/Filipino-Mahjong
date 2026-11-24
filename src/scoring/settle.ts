// Settle an ended hand: score every win and produce its payments. Instant payouts were already
// made during the hand (they are in HandState.ledger).

import type { RulesConfig } from '../rules/schema';
import type { HandState } from '../engine/hand/types';
import type { Payment } from '../engine/types';
import { factsFromWin } from './facts';
import { type WinScore, evaluateWin } from './evaluate';
import { winPayments } from './payments';

export interface HandSettlement {
  scores: WinScore[];
  payments: Payment[];
}

export function settleHand(s: HandState, rules: RulesConfig): HandSettlement {
  if (s.step !== 'ended' || !s.result) throw new Error('settleHand needs an ended hand');
  if (s.result.kind === 'draw') return { scores: [], payments: [] };
  const scores = s.result.wins.map((w) => evaluateWin(factsFromWin(s, rules, w), rules));
  return { scores, payments: scores.flatMap((sc) => winPayments(sc, rules)) };
}
