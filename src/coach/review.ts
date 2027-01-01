// Hand review: the finished hand is played again and, at each of your decisions, the hard player says what it would
// have done with exactly what you could see. Nothing hidden is used, so the advice is what good play looked like at the
// time, not hindsight.

import { JOKER, type Scored, weighClaims, weighDiscards } from '../ai/policy';
import { type Action, legalActions } from '../engine/hand';
import type { MatchState } from '../engine/match';
import type { Seat } from '../engine/seating';
import { type PlayerView, viewFor } from '../engine/view';
import type { Kind } from '../rules/catalog';
import type { RulesConfig } from '../rules/schema';
import { type TileId, buildTileSet } from '../rules/tileset';
import { replayHand } from './replay';

/** Discards closer than this on the coach's scale are a matter of taste. One step from ready is 100, one useful tile is 1. */
export const CLOSE = 6;

export type Reason = 'slower' | 'fewerWinning' | 'fewerUseful' | 'riskier' | 'value';
export interface Side { away: number; useful: number; danger: number }

export interface DiscardJudgment {
  verdict: 'best' | 'close' | 'miss';
  tile: TileId;
  better: TileId;
  /** how much better the coach's tile is, on the coach's scale */
  gap: number;
  reason: Reason;
  mine: Side;
  coach: Side;
}

const discardsIn = (legal: readonly Action[]) => legal.filter((a) => a.type === 'discard');
const kindKey = (view: PlayerView, rules: RulesConfig, tile: TileId): Kind => (view.jokerIds.includes(tile) ? JOKER : buildTileSet(rules).kindOf[tile]!);

/** The tiles a position lets you throw, as the engine would offer them. */
export function discardsOf(view: PlayerView, rules: RulesConfig): Extract<Action, { type: 'discard' }>[] {
  const free = view.myHand.concealed.filter((t) => rules.joker.discard !== 'forbidden' || !view.jokerIds.includes(t));
  return (free.length ? free : view.myHand.concealed).map((tile) => ({ type: 'discard', seat: view.seat, tile }));
}

/** The first reason that applies is the one that matters most. */
function reasonFor(mine: Scored, best: Scored): Reason {
  if (mine.sh > best.sh) return 'slower';
  if (mine.sh === best.sh && mine.useful < best.useful) return best.sh === 0 ? 'fewerWinning' : 'fewerUseful';
  return mine.danger > best.danger * 1.15 ? 'riskier' : 'value';
}

/** One discard against the coach's choice. Null when there was nothing to choose. */
export function judge(view: PlayerView, rules: RulesConfig, tile: TileId): DiscardJudgment | null {
  const { rows } = weighDiscards(view, discardsOf(view, rules), rules);
  const key = kindKey(view, rules, tile);
  const mine = rows.find((r) => r.kind === key), best = rows[0];
  if (!mine || !best || rows.length < 2) return null;
  const gap = best.score - mine.score;
  const side = (r: Scored): Side => ({ away: r.sh, useful: r.useful, danger: r.danger });
  return { verdict: mine.kind === best.kind ? 'best' : gap < CLOSE ? 'close' : 'miss', tile, better: best.action.tile, gap, reason: reasonFor(mine, best), mine: side(mine), coach: side(best) };
}

export type Point =
  | ({ kind: 'discard'; turn: number; view: PlayerView } & DiscardJudgment)
  /** did: what you answered; coach: what the coach would have; away: steps from ready after each */
  | { kind: 'claim'; turn: number; tile: TileId; did: Action['type']; coach: Action['type']; away: { now: number; did: number; coach: number }; gap: number }
  | { kind: 'missedWin'; turn: number; selfDraw: boolean; gap: number };

export interface Review {
  /** real choices: discards with more than one option, and claims */
  decisions: number;
  agreed: number;
  close: number;
  points: Point[];
  dealtIn: boolean;
}

const WIN = 1000;
const STEP = 100;

/** Reviews hand `index` of a match for `seat`, or null when the hand cannot be played again. */
export function reviewHand(match: MatchState, index: number, seat: Seat = 0): Review | null {
  const out: Review = { decisions: 0, agreed: 0, close: 0, points: [], dealtIn: false };
  let turn = 0;
  const visit = (m: MatchState, action: Action) => {
    if (action.seat !== seat) return;
    const { hand, rules } = m;
    const legal = legalActions(hand, rules, seat);
    const offered = legal.find((a) => a.type === 'selfDrawWin' || a.type === 'claimWin');
    if (offered) {
      if (action.type !== offered.type) out.points.push({ kind: 'missedWin', turn: Math.max(turn, 1), selfDraw: offered.type === 'selfDrawWin', gap: WIN });
      return; // whatever else was possible, the win was the choice
    }
    const view = viewFor(hand, seat);
    if (hand.step === 'claims') {
      if (!hand.claim || !legal.some((a) => a.type === 'kang' || a.type === 'pung' || a.type === 'chow')) return;
      const { now, choice, after } = weighClaims(view, legal, rules);
      const away = (a: Action) => after.find((x) => x.action.type === a.type && (a.type !== 'chow' || JSON.stringify(x.action) === JSON.stringify(a)))?.sh ?? now;
      const steps = { now, did: away(action), coach: away(choice) };
      out.decisions++;
      if (action.type === choice.type) out.agreed++;
      else if (action.type !== 'pass' && choice.type !== 'pass' && steps.did === steps.coach) out.close++;
      else out.points.push({ kind: 'claim', turn: Math.max(turn, 1), tile: hand.claim.tile, did: action.type, coach: choice.type, away: steps, gap: Math.max(20, (steps.did - steps.coach) * STEP) });
      return;
    }
    if (action.type !== 'discard') return;
    turn++;
    if (discardsIn(legal).length < 2) return;
    const j = judge(view, rules, action.tile);
    if (!j) return;
    out.decisions++;
    if (j.verdict === 'best') out.agreed++;
    else if (j.verdict === 'close') out.close++;
    else out.points.push({ kind: 'discard', turn, view, ...j });
  };
  if (!replayHand(match, index, visit)) return null;
  const end = match.history[index]!.result;
  out.dealtIn = end.kind === 'win' && end.wins.some((w) => w.from === seat);
  return out;
}

/** The few points worth showing: the costliest ones, back in the order they happened. */
export const keyPoints = (review: Review, max = 5): Point[] => [...review.points].sort((a, b) => b.gap - a.gap).slice(0, max).sort((a, b) => a.turn - b.turn);
