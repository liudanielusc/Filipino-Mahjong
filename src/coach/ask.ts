// Ask about any hand: one on a real table, one from a photo, one from an argument. The tiles typed in become exactly what a seat at
// the app's own table would see, and the same coach and scorer answer. Three questions, told apart by what was entered:
//   a hand with one tile too few     what finishes it or brings it closer, and how likely that is
//   the same, and a tile was thrown  take it or leave it
//   a full hand                      which tile to throw

import { type AiCtx, makeCtx, shanten, shapeOf, withKind } from '../ai/features';
import { JOKER, weighClaims, weighDiscards } from '../ai/policy';
import type { Action } from '../engine/hand';
import type { Meld } from '../engine/hand/types';
import type { PlayerView } from '../engine/view';
import { type Kind, isSuited } from '../rules/catalog';
import type { RulesConfig } from '../rules/schema';
import { type TileId, buildTileSet } from '../rules/tileset';
import { type OpenSet, type WinEntry, copiesUsed, kindsOfSet, scoreEntry, tilesNeeded } from '../scorer/win';
import { PLAYABLE_SLOTS } from '../solver/counts';
import { BAHAY_PER_HAND } from '../solver/solver';
import { discardsOf } from './review';

export interface Question {
  open: OpenSet[];
  hand: Kind[];
  /** The tile flipped as the joker. */
  flipped: Kind | null;
  /** Tiles already out: thrown, or in the others' open sets. */
  seen: Kind[];
  /** A tile someone just threw, and whether that player sits on your left. */
  thrown: { kind: Kind; left: boolean } | null;
}
export const EMPTY_QUESTION: Question = { open: [], hand: [], flipped: null, seen: [], thrown: null };

export interface Helps { kind: Kind; left: number; /** in quarter-units: drawn yourself, and on a discard; null when it does not count here */ drawn: number | null; claimed: number | null }
export type Answer =
  | { is: 'unfinished'; say: string }
  | { is: 'won'; worth: number | null }
  | { is: 'waiting'; away: number; tiles: Helps[]; left: number; unseen: number; /** chance that one of your next 1 and 5 draws helps */ next: number; five: number }
  | { is: 'claim'; choice: 'win' | 'pung' | 'chow' | 'kang' | 'pass'; with: Kind[]; now: number; after: number }
  | { is: 'throw'; options: { kind: Kind; away: number; useful: number; gap: number }[] };

const asEntry = (q: Pick<Question, 'open' | 'hand' | 'flipped'>): Pick<WinEntry, 'open' | 'hand' | 'flipped'> => ({ open: q.open, hand: q.hand, flipped: q.flipped });
function copies(q: Question, rules: RulesConfig): Map<Kind, number> {
  const used = copiesUsed(asEntry(q), rules);
  [...q.seen, ...(q.thrown ? [q.thrown.kind] : [])].forEach((k) => used.set(k, (used.get(k) ?? 0) + 1));
  return used;
}
const fits = (q: Question, rules: RulesConfig) => [...copies(q, rules).values()].every((n) => n <= 4);
/** Whether one more tile can be entered there: no tile exists five times. */
export function canPut(q: Question, rules: RulesConfig, to: 'hand' | 'seen' | 'thrown', k: Kind): boolean {
  if (to === 'hand') return q.hand.length < tilesNeeded(q.open) && fits({ ...q, hand: [...q.hand, k] }, rules);
  return fits(to === 'seen' ? { ...q, seen: [...q.seen, k] } : { ...q, thrown: { kind: k, left: false } }, rules);
}
export function canLay(q: Question, rules: RulesConfig, s: OpenSet): boolean {
  if (q.open.length >= BAHAY_PER_HAND || (s.type === 'chow' && (!isSuited(s.kind) || s.kind % 9 > 6))) return false;
  const next = { ...q, open: [...q.open, s] };
  return q.hand.length <= tilesNeeded(next.open) && fits(next, rules);
}

/** The position as a seat at the app's table would see it. Seen tiles lie among your own discards, so they say nothing about anybody. */
export function viewOf(q: Question, rules: RulesConfig): PlayerView {
  const tiles = buildTileSet(rules);
  const next = new Map<Kind, number>();
  const take = (k: Kind): TileId => {
    const n = next.get(k) ?? 0;
    next.set(k, n + 1);
    return tiles.idsByKind[k]![n]!;
  };
  const melds: Meld[] = q.open.map((s) => ({ type: s.type, tiles: kindsOfSet(s).map(take) }));
  const concealed = q.hand.map(take), discards = q.seen.map(take);
  const thrown = q.thrown ? take(q.thrown.kind) : null;
  const jokers = rules.joker.enabled && q.flipped !== null ? tiles.idsByKind[q.flipped]! : [];
  const from = q.thrown?.left ? 3 : 2;
  const none = () => ({ concealedCount: 16, melds: [], flowers: [], discards: [] });
  return {
    seat: 0, dealer: 1, seatWinds: [3, 0, 1, 2] as unknown as PlayerView['seatWinds'], turn: thrown === null ? 0 : from, step: thrown === null ? 'turn' : 'claims', turnSource: 'draw', drawnTile: null,
    myHand: { concealed, melds, flowers: [], discards } as unknown as PlayerView['myHand'],
    players: [{ concealedCount: concealed.length, melds, flowers: [], discards }, none(), none(), none()],
    ...(jokers.length ? { jokerIndicator: jokers[jokers.length - 1]! } : {}),
    jokerIds: rules.joker.liveCopies === 3 ? jokers.slice(0, -1) : [...jokers],
    wallDrawable: 60, lastDiscard: null as never, tableDiscards: 20,
    claim: thrown === null ? null : { tile: thrown, from, kind: 'discard' },
  } as PlayerView;
}

const ALONE = { dealer: 1, dealerStreak: 0, doubles: false } as const;
function worth(q: Question, rules: RulesConfig, winning: Kind, hand: Kind[], method: 'selfDraw' | 'discard'): number | null {
  const s = scoreEntry({ seat: 0, method, ...(method === 'discard' ? { from: 1 as const } : {}), open: q.open, hand, winning, flipped: q.flipped, flowers: 0, early: false, lastCopy: q.seen.filter((k) => k === winning).length === 3 }, rules, ALONE);
  return s.ok ? s.score.handValue + s.score.flatValue : null;
}

/** Chance that at least one of `good` tiles is among the next `draws` from `all`. */
export function chance(good: number, all: number, draws: number): number {
  let miss = 1;
  for (let i = 0; i < draws && all - i > 0; i++) miss *= Math.max(0, all - good - i) / (all - i);
  return 1 - miss;
}

/** Every kind that brings the hand closer, with the copies nobody has shown. */
function helping(ctx: AiCtx, view: PlayerView): { away: number; tiles: { kind: Kind; left: number }[] } {
  const shape = shapeOf(ctx, view.myHand.concealed, view.myHand.melds), away = shanten(ctx, shape), tiles: { kind: Kind; left: number }[] = [];
  for (let k = 0; k < PLAYABLE_SLOTS; k++) {
    if (ctx.tiles.roleOf[k] !== 'playable' || k === ctx.jokerKind) continue;
    if (shanten(ctx, withKind(shape, k)) < away) tiles.push({ kind: k, left: ctx.unseen[k]! });
  }
  if (ctx.jokerKind !== undefined) tiles.push({ kind: ctx.jokerKind, left: ctx.unseenJokers });
  return { away, tiles };
}

function claimsOn(view: PlayerView, ctx: AiCtx, thrown: NonNullable<Question['thrown']>, rules: RulesConfig): Action[] {
  const natural = (k: Kind) => view.myHand.concealed.filter((t) => !view.jokerIds.includes(t) && ctx.tiles.kindOf[t] === k);
  const same = natural(thrown.kind).length, legal: Action[] = [{ type: 'pass', seat: 0 }];
  if (view.jokerIds.includes(view.claim!.tile) && rules.joker.enabled) return legal; // a thrown joker helps nobody's sets
  if (same >= 2) legal.push({ type: 'pung', seat: 0 } as Action);
  if (same >= 3) legal.push({ type: 'kang', seat: 0 } as Action);
  if (thrown.left && isSuited(thrown.kind)) {
    const r = thrown.kind % 9;
    for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]] as const) {
      if (r + a < 0 || r + b > 8) continue;
      const x = natural(thrown.kind + a)[0], y = natural(thrown.kind + b)[0];
      if (x !== undefined && y !== undefined) legal.push({ type: 'chow', seat: 0, tiles: [x, y] } as Action);
    }
  }
  return legal;
}

export function ask(q: Question, rules: RulesConfig): Answer {
  const need = tilesNeeded(q.open), short = need - 1 - q.hand.length;
  if (rules.joker.enabled && q.flipped === null) return { is: 'unfinished', say: 'Choose the tile that was flipped as the joker.' };
  if (!fits(q, rules)) return { is: 'unfinished', say: 'One tile is entered more than four times.' };
  if (short > 0) return { is: 'unfinished', say: `${short} more ${short === 1 ? 'tile' : 'tiles'} for a hand that waits, ${short + 1} for a hand that has to throw one.` };
  const view = viewOf(q, rules), ctx = makeCtx(view, rules);

  if (q.hand.length === need) {
    const best = Math.max(-1, ...[...new Set(q.hand)].map((k) => worth(q, rules, k, q.hand, 'selfDraw') ?? -1));
    if (best >= 0 || shanten(ctx, shapeOf(ctx, view.myHand.concealed, view.myHand.melds)) < 0) return { is: 'won', worth: best >= 0 ? best : null };
    const { rows } = weighDiscards(view, discardsOf(view, rules), rules);
    return { is: 'throw', options: rows.map((r) => ({ kind: r.kind === JOKER ? q.flipped! : r.kind, away: r.sh, useful: r.useful, gap: rows[0]!.score - r.score })) };
  }

  const { away, tiles } = helping(ctx, view);
  if (q.thrown) {
    const t = q.thrown;
    if (away === 0 && worth(q, rules, t.kind, [...q.hand, t.kind], 'discard') !== null) return { is: 'claim', choice: 'win', with: [], now: 0, after: -1 };
    const w = weighClaims(view, claimsOn(view, ctx, t, rules), rules), c = w.choice;
    const after = w.after.find((x) => x.action === c)?.sh ?? w.now;
    const held = c.type === 'chow' ? c.tiles.map((x) => ctx.tiles.kindOf[x]!) : [];
    return { is: 'claim', choice: c.type as 'pung' | 'chow' | 'kang' | 'pass', with: held, now: w.now, after };
  }
  const all = tiles.map(({ kind, left }): Helps => {
    const full = [...q.hand, kind];
    return { kind, left, drawn: away === 0 ? worth(q, rules, kind, full, 'selfDraw') : null, claimed: away === 0 ? worth(q, rules, kind, full, 'discard') : null };
  }).sort((a, b) => b.left - a.left || a.kind - b.kind);
  const left = all.reduce((n, t) => n + t.left, 0), unseen = ctx.unseen.reduce((n, x, k) => n + (ctx.tiles.roleOf[k] === 'playable' ? x : 0), 0) + ctx.unseenJokers;
  return { is: 'waiting', away, tiles: all, left, unseen, next: chance(left, unseen, 1), five: chance(left, unseen, 5) };
}
