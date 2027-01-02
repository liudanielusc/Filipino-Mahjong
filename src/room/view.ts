// What one player at a shared table may know, in the shape the table screen already draws: a MatchState turned so that
// the player sits at the bottom (seat 0), with every hidden tile, the wall, the seed and the action log taken out.

import type { Action, HandState, Meld } from '../engine/hand';
import type { HandSummary, MatchState } from '../engine/match';
import { SEATS, type Seat } from '../engine/seating';
import type { Payment } from '../engine/types';

/** Stands for a tile the player may not see. Real tile ids start at 0. */
const HIDDEN = -1;

/** Seat `s` as seen from `me`: 0 = me, 1 = my right, and so on. */
export const toView = (s: Seat, me: Seat): Seat => ((s - me + 4) % 4) as Seat;
export const fromView = (v: Seat, me: Seat): Seat => ((v + me) % 4) as Seat;
export const turned = <T>(list: readonly T[], me: Seat): T[] => SEATS.map((v) => list[fromView(v, me)]!);

const turnAction = (a: Action, me: Seat): Action => ({ ...a, seat: toView(a.seat, me) });
const turnPayments = (ps: readonly Payment[], me: Seat): Payment[] => ps.map((p) => ({ ...p, from: toView(p.from, me), to: toView(p.to, me) }));

function turnMeld(m: Meld, me: Seat, mine: boolean): Meld {
  const out: Meld = { ...m, tiles: m.type === 'secret' && !mine ? m.tiles.map((_, i) => HIDDEN - i) : [...m.tiles] };
  if (m.claimedFrom !== undefined) out.claimedFrom = toView(m.claimedFrom, me);
  return out;
}

function turnResult(r: HandState['result'], me: Seat): HandState['result'] {
  if (!r || r.kind === 'draw') return r;
  return { kind: 'win', wins: r.wins.map((w) => ({ ...w, seat: toView(w.seat, me), ...(w.from !== undefined ? { from: toView(w.from, me) } : {}) })) };
}

const turnSummary = (h: HandSummary, me: Seat): HandSummary => ({
  ...h,
  dealer: toView(h.dealer, me),
  result: turnResult(h.result, me)!,
  scores: h.scores.map((s) => ({ ...s, seat: toView(s.seat, me), ...(s.from !== undefined ? { from: toView(s.from, me) } : {}) })),
  payments: turnPayments(h.payments, me),
});

function turnHand(h: HandState, me: Seat): HandState {
  const c = h.claim;
  const mine = c?.options[me];
  const answered = c?.responses[me];
  return {
    ...h,
    dealer: toView(h.dealer, me),
    seatWinds: turned(h.seatWinds, me),
    wall: { ...h.wall, tiles: [] },
    wallBreak: { ...h.wallBreak, wallSeat: toView(h.wallBreak.wallSeat, me) },
    players: turned(h.players, me).map((p, v) => ({
      ...p,
      concealed: v === 0 ? [...p.concealed] : p.concealed.map((_, i) => HIDDEN - i),
      melds: p.melds.map((m) => turnMeld(m, me, v === 0)),
    })),
    turn: toView(h.turn, me),
    drawnTile: h.turn === me ? h.drawnTile : null,
    // who else could claim is not public, so only the player's own options stay
    claim: c && {
      kind: c.kind,
      tile: c.tile,
      from: toView(c.from, me),
      options: mine ? { 0: mine.map((a) => turnAction(a, me)) } : {},
      responses: answered ? { 0: turnAction(answered, me) } : {},
      ...(c.sagasa ? { sagasa: { ...c.sagasa, seat: toView(c.sagasa.seat, me) } } : {}),
    },
    lastDiscard: h.lastDiscard && { ...h.lastDiscard, seat: toView(h.lastDiscard.seat, me) },
    ...(h.joker.indicator === undefined ? { joker: { ...h.joker, kind: undefined }, jokerIds: [] } : {}),
    ledger: turnPayments(h.ledger, me),
    result: turnResult(h.result, me),
  };
}

export function matchFor(m: MatchState, me: Seat): MatchState {
  const last = m.history.at(-1);
  return {
    version: m.version,
    seed: '', // the seed would give away every tile
    rules: m.rules,
    rng: [0, 0, 0, 0],
    firstDealer: { dealer: toView(m.firstDealer.dealer, me), diceRounds: [] },
    progress: {
      ...m.progress,
      dealer: toView(m.progress.dealer, me),
      jaiAlai: { markers: turned(m.progress.jaiAlai.markers, me), potsWon: turned(m.progress.jaiAlai.potsWon, me) },
    },
    hand: turnHand(m.hand, me),
    balances: turned(m.balances, me),
    history: last ? [turnSummary(last, me)] : [],
    actionLog: [],
    phase: m.phase,
  };
}

/** An action as the player's own screen sent it (they are always seat 0 there), back at their real seat. */
export const actionAt = (a: Action, me: Seat): Action => ({ ...a, seat: me });
export const legalFor = (list: readonly Action[], me: Seat): Action[] => list.map((a) => turnAction(a, me));
