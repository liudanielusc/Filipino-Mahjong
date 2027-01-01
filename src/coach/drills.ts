// Practice problems. They are not written by hand: computer players play whole hands and the positions worth learning
// from are kept, so every problem comes from a real table.

import { type Scored, weighDiscards } from '../ai/policy';
import { aiAction } from '../ai';
import { legalActions, seatsToAct } from '../engine/hand';
import { applyMatchAction, createMatch } from '../engine/match';
import { createRng } from '../engine/rng';
import { type PlayerView, viewFor } from '../engine/view';
import { PINOY_STANDARD } from '../rules/presets';
import { discardsOf } from './review';

export const DAILY_SIZE = 5;
export type DrillLevel = 'easy' | 'medium' | 'hard';
export interface Drill { id: string; level: DrillLevel; view: PlayerView }

/** The day's problems use the standard rules, so changing your own table never changes them. */
export const DRILL_RULES = PINOY_STANDARD;
const LADDER: DrillLevel[] = ['easy', 'easy', 'medium', 'medium', 'hard'];
const MAX_HANDS = 40;
const CLEAR = 8; // how far the best tile must lead for the question to be fair

/** How instructive a position is; null when there is no clear best tile or nothing to get wrong. */
export function gradeDrill(rows: readonly Scored[]): DrillLevel | null {
  const [best, next] = rows;
  if (!best || !next || rows.length < 5 || best.sh < 0 || best.score - next.score < CLEAR) return null;
  // rivals keep the hand just as close to ready, so counting steps alone does not solve it
  const rivals = rows.filter((r) => r !== best && r.sh === best.sh);
  if (rivals.length === 0) return 'easy';
  // hard: the tile that leaves the most useful tiles is not the answer, so safety or value decides
  if (rivals.some((r) => r.useful >= best.useful)) return 'hard';
  return rivals.length >= 4 && best.score - next.score < 2 * CLEAR ? 'hard' : 'medium';
}

/** One hand between four computer players, with every discard decision passed to `visit`. */
function playHand(seed: string, visit: (view: PlayerView) => void): void {
  let m = createMatch(DRILL_RULES, seed);
  const rng = createRng(`${seed}-ai`);
  while (m.phase === 'playing') {
    const seat = seatsToAct(m.hand, m.rules)[0]!;
    const action = aiAction(m.hand, m.rules, seat, 'medium', rng);
    if (action.type === 'discard' && !legalActions(m.hand, m.rules, seat).some((a) => a.type === 'selfDrawWin')) visit(viewFor(m.hand, seat));
    m = applyMatchAction(m, action).match;
  }
}

/**
 * The problems for a date: the same for everyone, easiest first, at most one from each hand. Making them takes a moment,
 * so this stops after every hand and a screen can go on drawing in between; dailyDrills runs it to the end.
 */
export function* findDrills(day: string): Generator<undefined, Drill[]> {
  const found: Record<DrillLevel, PlayerView[]> = { easy: [], medium: [], hard: [] };
  const need = (l: DrillLevel) => LADDER.filter((x) => x === l).length - found[l].length;
  for (let h = 0; h < MAX_HANDS && LADDER.some((l) => need(l) > 0); h++) {
    yield;
    const here: { level: DrillLevel; view: PlayerView }[] = [];
    playHand(`todas ${day} ${h}`, (view) => {
      if (view.tableDiscards < 4) return; // the first go-round is mostly lone tiles
      const level = gradeDrill(weighDiscards(view, discardsOf(view, DRILL_RULES), DRILL_RULES).rows);
      if (level && need(level) > 0) here.push({ level, view });
    });
    const level = (['hard', 'medium', 'easy'] as const).find((l) => here.some((x) => x.level === l)); // the scarcest first
    if (!level) continue;
    const pool = here.filter((x) => x.level === level);
    found[level].push(pool[Math.floor(pool.length / 2)]!.view); // from the middle of the hand
  }
  const used: Record<DrillLevel, number> = { easy: 0, medium: 0, hard: 0 };
  return LADDER.flatMap((level) => {
    const view = found[level][used[level]++];
    return view ? [{ level, view }] : [];
  }).map((d, i) => ({ id: `${day}#${i + 1}`, ...d }));
}

export function dailyDrills(day: string): Drill[] {
  const g = findDrills(day);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}
