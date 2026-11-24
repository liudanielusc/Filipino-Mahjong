// Hand-level state, actions and events (docs/ARCHITECTURE.md §3).
// HandState is plain JSON, so it snapshots and restores exactly. Rules are not stored here; the
// match keeps a frozen copy and passes it to every engine call.

import type { Kind } from '../../rules/catalog';
import type { InstantId } from '../../rules/schema';
import type { TileId } from '../../rules/tileset';
import type { Reading } from '../../solver/solver';
import type { Seat, Wind } from '../seating';
import type { JokerState } from '../setup';
import type { Payment } from '../types';
import type { Wall, WallBreak } from '../wall';

export type MeldType = 'chow' | 'pung' | 'kang' | 'secret' | 'sagasa' | 'beauty' | 'news';

export interface Meld {
  type: MeldType;
  tiles: TileId[];
  claimedFrom?: Seat;
  claimedTile?: TileId;
  /** For a sagása: the tile added to the pung. */
  addedTile?: TileId;
}

export interface PlayerHand {
  concealed: TileId[];
  melds: Meld[];
  flowers: TileId[];
  discards: TileId[];
  everHadFlower: boolean;
  thirteenFlowersPaid: boolean;
  turnsTaken: number;
}

/** How the current player came to hold their extra tile this turn. */
export type TurnSource = 'deal' | 'draw' | 'gift' | 'claim';

export type ClaimKind = 'win' | 'kang' | 'pung' | 'chow';

export interface ClaimWindow {
  kind: 'discard' | 'rob';
  tile: TileId;
  from: Seat;
  /** Legal claims per seat (seats with none are not asked). */
  options: Partial<Record<Seat, Action[]>>;
  responses: Partial<Record<Seat, Action>>;
  /** For a rob window: the sagása being declared. */
  sagasa?: { seat: Seat; meldIndex: number };
}

export type WinMethod = 'selfDraw' | 'discard' | 'robbedSagasa' | 'bisaklat';

export interface WinRecord {
  seat: Seat;
  method: WinMethod;
  winningTile: TileId;
  /** Discarder (or sagása declarer when robbed). */
  from?: Seat;
  /** Won on a kang gift tile. */
  onGift: boolean;
  /** No drawable tiles were left when the hand was won. */
  lastTile: boolean;
  tableDiscards: number;
  readings: Reading[];
}

export type HandEnd =
  | { kind: 'win'; wins: WinRecord[] }
  | { kind: 'draw'; reason: 'wallExhausted' };

export type HandStep = 'turn' | 'claims' | 'ended';

export interface HandState {
  dealer: Seat;
  /** Hands the máno has already kept the deal (for dealer-streak bonuses). */
  dealerStreak: number;
  seatWinds: Wind[];
  wall: Wall;
  wallBreak: WallBreak;
  doubles: boolean;
  joker: JokerState;
  /** Tile ids that act as jokers this hand. */
  jokerIds: TileId[];
  players: PlayerHand[];
  turn: Seat;
  step: HandStep;
  turnSource: TurnSource;
  drawnTile: TileId | null;
  claim: ClaimWindow | null;
  lastDiscard: { seat: Seat; tile: TileId } | null;
  tableDiscards: number;
  ledger: Payment[];
  result: HandEnd | null;
}

export type Action =
  | { type: 'discard'; seat: Seat; tile: TileId }
  | { type: 'selfDrawWin'; seat: Seat }
  | { type: 'secret'; seat: Seat; kind: Kind }
  | { type: 'sagasa'; seat: Seat; meldIndex: number }
  | { type: 'beauty'; seat: Seat }
  | { type: 'news'; seat: Seat }
  | { type: 'claimWin'; seat: Seat }
  | { type: 'kang'; seat: Seat }
  | { type: 'pung'; seat: Seat }
  | { type: 'chow'; seat: Seat; tiles: [TileId, TileId] }
  | { type: 'pass'; seat: Seat };

export type HandEvent =
  | { type: 'draw'; seat: Seat; tile: TileId; from: 'wall' | 'gift' }
  | { type: 'flower'; seat: Seat; flower: TileId; replacement: TileId | null }
  | { type: 'discard'; seat: Seat; tile: TileId }
  | { type: 'claimWindow'; seats: Seat[]; tile: TileId; kind: 'discard' | 'rob' }
  | { type: 'meld'; seat: Seat; meld: Meld }
  | { type: 'instant'; reason: InstantId; seat: Seat; payments: Payment[] }
  | { type: 'robbed'; seat: Seat; from: Seat; tile: TileId }
  | { type: 'win'; win: WinRecord }
  | { type: 'exhausted' };

export class IllegalActionError extends Error {
  constructor(message: string, readonly action: Action) {
    super(message);
    this.name = 'IllegalActionError';
  }
}
