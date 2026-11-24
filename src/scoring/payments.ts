// Turning a scored win into payments (docs/RULES.md §8.1):
//   tódas  (discard win, or robbing a sagása): the discarder/declarer pays H × 2, the others H × 1
//   búnot  (self-draw, bisaklat): each pays H × 2
// then flat amounts, the máno's extra when the máno pays, and doubles. Multipliers come from config.

import type { RulesConfig } from '../rules/schema';
import { SEATS } from '../engine/seating';
import type { Payment } from '../engine/types';
import type { WinScore } from './evaluate';

export interface PayerLine {
  from: number;
  multiplier: number;
  dealerExtra: number;
  amount: number;
}

export function payerLines(score: WinScore, rules: RulesConfig): PayerLine[] {
  const f = score.facts;
  const sc = rules.scoring;
  const selfDraw = f.method === 'selfDraw' || f.method === 'bisaklat';
  const dealerExtraBase = rules.dealer.bonus + rules.dealer.streakBonus * f.dealerStreak;
  return SEATS.filter((s) => s !== f.seat).map((from) => {
    const multiplier = selfDraw ? sc.selfDrawMultiplier : from === f.from ? sc.discardWinDiscarderMultiplier : sc.discardWinOthersMultiplier;
    // The máno pays extra when someone else wins; a winning máno's extra is already in H.
    const dealerExtra = f.seat !== f.dealer && from === f.dealer ? dealerExtraBase : 0;
    let base = score.handValue + dealerExtra;
    if (sc.cap !== null) base = Math.min(base, sc.cap);
    const amount = (base * multiplier + score.flatValue) * (f.doubles ? 2 : 1);
    return { from, multiplier, dealerExtra, amount };
  });
}

export function winPayments(score: WinScore, rules: RulesConfig): Payment[] {
  return payerLines(score, rules)
    .filter((l) => l.amount > 0)
    .map((l) => ({ from: l.from as Payment['from'], to: score.facts.seat, amount: l.amount, reason: 'win' as const }));
}
