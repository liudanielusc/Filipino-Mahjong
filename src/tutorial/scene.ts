// Scripted hand states for the tutorial: exact tiles in each hand, built with the same engine
// types the game uses, so tutorial tasks are checked by the real legalActions().

import { type Action, type HandState, apply } from '../engine/hand';
import { parseKinds, pickTiles } from '../engine/notation';
import { type Seat, seatWinds } from '../engine/seating';
import type { RulesConfig } from '../rules/schema';
import { buildTileSet, type TileId } from '../rules/tileset';

export interface SceneScript {
  rules: RulesConfig;
  hands: [string, string, string, string];
  turn: Seat;
  jokerKind?: string;
  /** An action to run first (e.g. an opponent's discard that opens a claim window). */
  then?: (s: HandState) => Action;
}

export function buildScene(script: SceneScript): HandState {
  const set = buildTileSet(script.rules);
  const used = new Set<TileId>();
  let jokerIds: TileId[] = [];
  let jokerKind: number | undefined;
  let indicator: TileId | undefined;
  if (script.jokerKind) {
    jokerKind = parseKinds(script.jokerKind)[0]!;
    const ids = set.idsByKind[jokerKind]!;
    indicator = ids[ids.length - 1]!;
    used.add(indicator);
    jokerIds = ids.filter((t) => t !== indicator);
  }
  const players = script.hands.map((n) => ({
    concealed: pickTiles(set, parseKinds(n), used),
    melds: [],
    flowers: [],
    discards: [],
    everHadFlower: true,
    thirteenFlowersPaid: false,
    turnsTaken: 1,
  }));
  const wall = Array.from({ length: set.size }, (_, i) => i).filter((t) => !used.has(t) && set.roleOf[set.kindOf[t]!] !== 'flower' && !jokerIds.includes(t));
  const turnHand = players[script.turn]!.concealed;
  let s: HandState = {
    dealer: 0,
    dealerStreak: 0,
    seatWinds: seatWinds(0),
    wall: { tiles: wall, front: 0, back: wall.length, reserved: 0 },
    wallBreak: { dice: [3, 4], wallSeat: 2, stack: 7, ringStartStack: 43, stacksPerWall: 18 },
    doubles: false,
    joker: { enabled: jokerKind !== undefined, ...(jokerKind !== undefined ? { kind: jokerKind, indicator } : {}), liveCopies: jokerKind !== undefined ? 3 : 0, indicatorInWall: false, flowersToDealer: [] },
    jokerIds,
    players,
    turn: script.turn,
    step: 'turn',
    turnSource: 'draw',
    drawnTile: turnHand[turnHand.length - 1] ?? null,
    claim: null,
    lastDiscard: null,
    tableDiscards: 9,
    ledger: [],
    result: null,
  };
  if (script.then) s = apply(s, script.rules, script.then(s)).state;
  return s;
}

/** First tile id in a seat's hand with the given notation kind. */
export function tileOf(s: HandState, rules: RulesConfig, seat: Seat, code: string): TileId {
  const set = buildTileSet(rules);
  const k = parseKinds(code)[0]!;
  const t = s.players[seat]!.concealed.find((id) => set.kindOf[id] === k);
  if (t === undefined) throw new Error(`seat ${seat} has no ${code}`);
  return t;
}
