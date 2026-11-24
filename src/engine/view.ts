// viewFor(): what one seat is allowed to know. The AI only ever receives a PlayerView, so it
// cannot see other hands, secret kangs' faces or the wall order.

import type { TileId } from '../rules/tileset';
import type { HandState, Meld } from './hand';
import type { Seat } from './seating';
import { drawableLeft } from './wall';

export interface OpponentView {
  concealedCount: number;
  melds: Meld[]; // secret kangs show no tiles
  flowers: TileId[];
  discards: TileId[];
}

export interface PlayerView {
  seat: Seat;
  dealer: Seat;
  seatWinds: HandState['seatWinds'];
  turn: Seat;
  step: HandState['step'];
  turnSource: HandState['turnSource'];
  drawnTile: TileId | null;
  myHand: HandState['players'][number];
  players: OpponentView[]; // index = seat (own seat included, unmasked)
  jokerIndicator?: TileId;
  jokerIds: TileId[];
  wallDrawable: number;
  lastDiscard: HandState['lastDiscard'];
  tableDiscards: number;
  claim: { tile: TileId; from: Seat; kind: 'discard' | 'rob' } | null;
}

export function viewFor(s: HandState, seat: Seat): PlayerView {
  const view: PlayerView = {
    seat,
    dealer: s.dealer,
    seatWinds: [...s.seatWinds],
    turn: s.turn,
    step: s.step,
    turnSource: s.turnSource,
    drawnTile: s.turn === seat ? s.drawnTile : null,
    myHand: structuredClone(s.players[seat]!),
    players: s.players.map((p, i) => ({
      concealedCount: p.concealed.length,
      melds: p.melds.map((m) => (i !== seat && m.type === 'secret' ? { type: 'secret', tiles: [] } : structuredClone(m))),
      flowers: [...p.flowers],
      discards: [...p.discards],
    })),
    jokerIds: s.joker.indicator !== undefined ? [...s.jokerIds] : [],
    wallDrawable: drawableLeft(s.wall),
    lastDiscard: s.lastDiscard,
    tableDiscards: s.tableDiscards,
    claim: s.claim ? { tile: s.claim.tile, from: s.claim.from, kind: s.claim.kind } : null,
  };
  if (s.joker.indicator !== undefined) view.jokerIndicator = s.joker.indicator;
  return view;
}
