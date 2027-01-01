// Words for the coach. Pure functions of the review, so they are tested without a screen.

import type { Habit } from '../../coach/progress';
import type { DiscardJudgment, Point, Review } from '../../coach/review';
import type { Action } from '../../engine/hand';

const n = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;
const away = (s: number) => (s <= 0 ? 'ready to win' : `${n(s, 'step')} from ready`);

/** Why the coach's tile is better. `name` turns a tile into its name. */
export function discardWhy(j: DiscardJudgment, name: (t: number) => string): string {
  const a = name(j.tile), b = name(j.better);
  switch (j.reason) {
    case 'slower': return `Throwing ${b} leaves you ${away(j.coach.away)}. Throwing ${a} leaves you ${away(j.mine.away)}.`;
    case 'fewerWinning': return `After ${b}, ${n(j.coach.useful, 'unseen tile')} would win for you. After ${a}, ${j.mine.useful}.`;
    case 'fewerUseful': return `After ${b}, ${n(j.coach.useful, 'unseen tile')} would bring you closer. After ${a}, ${j.mine.useful}.`;
    case 'riskier': return `${b} is just as good for your hand and safer to let go.`;
    case 'value': return `${b} keeps more of your hand in one suit, or is safer, at no cost to your hand.`;
  }
}

const CLAIM: Partial<Record<Action['type'], string>> = { pung: 'the pung', chow: 'the chow', kang: 'the kang', pass: 'nothing' };
export function claimWhy(p: Extract<Point, { kind: 'claim' }>, name: (t: number) => string): string {
  const tile = name(p.tile);
  if (p.did === 'pass') return `The coach would take ${CLAIM[p.coach]} on ${tile}: you were ${away(p.away.now)}, and it would leave you ${away(p.away.coach)}.`;
  if (p.coach === 'pass') return `You took ${CLAIM[p.did]} on ${tile}, but it left you ${away(p.away.did)}, no closer than before. The coach would pass and keep the hand flexible.`;
  return `The coach would take ${CLAIM[p.coach]} on ${tile} instead: it leaves you ${away(p.away.coach)}, not ${away(p.away.did)}.`;
}

export function summaryText(r: Review): string {
  if (!r.decisions) return 'You had no choices to make in this hand.';
  return `You and the coach agreed on ${r.agreed} of ${n(r.decisions, 'choice')}${r.close ? `, and ${r.close} more ${r.close === 1 ? 'was' : 'were'} close` : ''}.`;
}

export const HABIT: Record<Habit, string> = {
  slower: 'Most of your costly discards moved your hand away from ready. Before you throw a tile, check that it is not holding two sets together.',
  fewerUseful: 'Most of your costly discards kept your hand as close to ready but left fewer tiles that help. Keep the shapes that can be completed from both ends.',
  fewerWinning: 'Your costly discards often came when you were ready: another tile would have left more winning tiles.',
  riskier: 'You often had an equally good discard that was safer. When two tiles are worth the same to you, throw the one already on the table.',
  value: 'When two tiles are equally useful, look at which one keeps your hand in one suit and which one is safer.',
  claimedTooSoon: 'You often claim a tile that brings you no closer to ready. A claim shows part of your hand, so make it only when it saves a step.',
  passedTooOften: 'You often pass on a tile that would save you a step. With 16 tiles there are many sets to build, so a claim that moves you forward is usually right.',
};
