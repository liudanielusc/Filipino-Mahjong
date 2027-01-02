// A table that several people share, each on their own device. One device (the host) holds the real game; the others only
// ever receive matchFor() their own seat and send back a wish to move, which the engine checks like any other move.
// Empty seats, and people whose connection dropped, are played by the computer until someone sits there.
//
// Pure functions over a plain JSON value: no sockets, timers or React here.

import { type Difficulty, aiAction } from '../ai';
import { type Action, IllegalActionError, actionKey, legalActions, seatsToAct } from '../engine/hand';
import { type MatchState, applyMatchAction, createMatch } from '../engine/match';
import { type RngState, createRng, rngFromState } from '../engine/rng';
import { SEATS, type Seat } from '../engine/seating';
import type { RulesConfig } from '../rules/schema';
import { actionAt, legalFor, matchFor, turned } from './view';

export const ROOM_VERSION = 1;
export const MAX_NAME = 16;
export const HOST_ID = 'host';
const COMPUTERS = ['Kuya Jun', 'Lola Nena', 'Tito Ben', 'Ate Joy'];

export interface RoomSeat {
  /** The person sitting here, or null for a computer player. */
  id: string | null;
  name: string;
  /** A person whose device is not connected right now; the computer plays for them meanwhile. */
  away: boolean;
}

export interface Room {
  v: typeof ROOM_VERSION;
  rules: RulesConfig;
  level: Difficulty;
  seats: RoomSeat[];
  game: { match: MatchState; aiRng: RngState } | null;
}

/** Everything one player's device is told. Seats and names are turned so that the player is seat 0. */
export interface RoomUpdate {
  v: number;
  names: string[];
  people: { name: string; person: boolean; away: boolean }[];
  rulesName: string;
  match: MatchState | null;
  legal: Action[];
  /** The seat to play, when that is public. During a claim it stays null: who may claim is not. */
  waiting: Seat | null;
}

export const cleanName = (raw: unknown): string => (typeof raw === 'string' ? raw.replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '');

const computer = (i: number): RoomSeat => ({ id: null, name: COMPUTERS[i]!, away: false });

/** Two people with the same name get told apart. */
function freeName(seats: readonly RoomSeat[], wanted: string): string {
  const base = cleanName(wanted) || 'Player';
  const taken = new Set(seats.filter((s) => s.id !== null).map((s) => s.name));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`)) return `${base} ${n}`;
}

export function openRoom(hostName: string, rules: RulesConfig, level: Difficulty): Room {
  return { v: ROOM_VERSION, rules: structuredClone(rules), level, seats: [{ id: HOST_ID, name: cleanName(hostName) || 'Host', away: false }, computer(1), computer(2), computer(3)], game: null };
}

export const seatOf = (r: Room, id: string): Seat | null => {
  const i = r.seats.findIndex((s) => s.id === id);
  return i < 0 ? null : (i as Seat);
};

const withSeat = (r: Room, seat: Seat, next: RoomSeat): Room => ({ ...r, seats: r.seats.map((s, i) => (i === seat ? next : s)) });

/** Sit down, or come back to one's own seat. Null when four people already sit here. */
export function join(r: Room, id: string, name: string): Room | null {
  const back = seatOf(r, id);
  if (back !== null) return withSeat(r, back, { ...r.seats[back]!, away: false });
  const free = r.seats.findIndex((s) => s.id === null);
  return free < 0 ? null : withSeat(r, free as Seat, { id, name: freeName(r.seats, name), away: false });
}

/** The connection dropped. Before the first deal the seat is given up; afterwards it is kept for them. */
export function leave(r: Room, id: string): Room {
  const seat = seatOf(r, id);
  if (seat === null || seat === 0) return r;
  return withSeat(r, seat, r.game ? { ...r.seats[seat]!, away: true } : computer(seat));
}

export function start(r: Room, seed: string): Room {
  return { ...r, game: { match: createMatch(r.rules, seed), aiRng: createRng(`${seed}-ai`).state() } };
}

const withMatch = (r: Room, match: MatchState, aiRng = r.game!.aiRng): Room => ({ ...r, game: { match, aiRng } });

/** A move asked for by a person. Anything the rules don't allow right now leaves the table as it was. */
export function play(r: Room, id: string, wish: Action): Room {
  const seat = seatOf(r, id);
  const m = r.game?.match;
  if (seat === null || !m || m.phase !== 'playing') return r;
  try {
    // the engine's own copy of the move is played, never the object that came over the wire
    const key = actionKey(actionAt(wish, seat));
    const move = legalActions(m.hand, m.rules, seat).find((a) => actionKey(a) === key);
    return move ? withMatch(r, applyMatchAction(m, move).match) : r;
  } catch (e) {
    if (e instanceof IllegalActionError || e instanceof TypeError) return r;
    throw e;
  }
}

/** The seat the computer should move next: its own seats first, then those of people who are away. */
export function computerTurn(r: Room): { seat: Seat; standIn: boolean } | null {
  const m = r.game?.match;
  if (!m || m.phase !== 'playing') return null;
  const due = seatsToAct(m.hand, m.rules);
  const own = due.find((s) => r.seats[s]!.id === null);
  if (own !== undefined) return { seat: own, standIn: false };
  const gone = due.find((s) => r.seats[s]!.away);
  return gone === undefined ? null : { seat: gone, standIn: true };
}

export function playComputer(r: Room, seat: Seat): Room {
  const { match, aiRng } = r.game!;
  const rng = rngFromState(aiRng);
  const move = aiAction(match.hand, match.rules, seat, r.level, rng);
  return withMatch(r, applyMatchAction(match, move).match, rng.state());
}

export const dealNext = (r: Room): Room => (r.game?.match.phase === 'handOver' ? withMatch(r, applyMatchAction(r.game.match, { type: 'nextHand' }).match) : r);

export function updateFor(r: Room, seat: Seat): RoomUpdate {
  const m = r.game?.match ?? null;
  const seats = turned(r.seats, seat);
  const turn = m && m.phase === 'playing' && m.hand.step === 'turn' ? m.hand.turn : null;
  return {
    v: ROOM_VERSION,
    names: seats.map((s, i) => (i === 0 ? 'You' : s.name)),
    people: seats.map((s) => ({ name: s.name, person: s.id !== null, away: s.away })),
    rulesName: r.rules.name,
    match: m && matchFor(m, seat),
    legal: m && m.phase === 'playing' ? legalFor(legalActions(m.hand, m.rules, seat), seat) : [],
    waiting: turn === null || turn === seat ? null : SEATS[(turn - seat + 4) % 4]!,
  };
}
