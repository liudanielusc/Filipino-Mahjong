// Build a HandState directly from notation, for scenario tests. Jokers: give `jokerKind`; every
// copy of that kind in a hand is a joker, and one spare copy is used as the out-of-play indicator.

import type { RulesConfig } from '../../src/rules/schema';
import { buildTileSet, type TileId } from '../../src/rules/tileset';
import { parseKinds, pickTiles } from '../../src/engine/notation';
import type { HandState, Meld, MeldType, TurnSource } from '../../src/engine/hand';
import { type Seat, seatWinds } from '../../src/engine/seating';

export interface MeldScript {
  type: MeldType;
  tiles: string;
  claimedFrom?: Seat;
}

export interface HandScript {
  rules: RulesConfig;
  hands: [string, string, string, string];
  melds?: Partial<Record<Seat, MeldScript[]>>;
  dealer?: Seat;
  turn?: Seat;
  turnSource?: TurnSource;
  jokerKind?: string;
  /** Next draws from the draw wall, in order. */
  front?: string;
  /** Next draws from the flower wall (gifts, flower replacements), in order. */
  back?: string;
  /** Extra filler tiles between front and back (default: all leftover non-flower tiles). */
  filler?: number;
  turnsTaken?: number;
  tableDiscards?: number;
  dealerStreak?: number;
  /** Flowers already collected, per seat (notation, e.g. '1z 3f'). */
  flowers?: Partial<Record<Seat, string>>;
  /** Tiles already discarded, per seat (face up, for "hardest"). */
  discards?: Partial<Record<Seat, string>>;
}

export function buildHand(script: HandScript): HandState {
  const { rules } = script;
  const set = buildTileSet(rules);
  const used = new Set<TileId>();
  const dealer = script.dealer ?? 0;
  const turn = script.turn ?? dealer;

  let jokerIds: TileId[] = [];
  let indicator: TileId | undefined;
  let jokerKind: number | undefined;
  if (script.jokerKind) {
    jokerKind = parseKinds(script.jokerKind)[0]!;
    const ids = set.idsByKind[jokerKind]!;
    indicator = ids[ids.length - 1]!; // the indicator is the last copy
    used.add(indicator);
    jokerIds = ids.filter((t) => t !== indicator);
  }

  const players = script.hands.map((notation, seat) => {
    const concealed = pickTiles(set, parseKinds(notation), used);
    const melds: Meld[] = (script.melds?.[seat as Seat] ?? []).map((m) => {
      const meld: Meld = { type: m.type, tiles: pickTiles(set, parseKinds(m.tiles), used) };
      if (m.claimedFrom !== undefined) meld.claimedFrom = m.claimedFrom;
      return meld;
    });
    const flowers = pickTiles(set, parseKinds(script.flowers?.[seat as Seat] ?? ''), used);
    const discards = pickTiles(set, parseKinds(script.discards?.[seat as Seat] ?? ''), used);
    return {
      concealed,
      melds,
      flowers,
      discards,
      everHadFlower: flowers.length > 0,
      thirteenFlowersPaid: flowers.length >= 13,
      turnsTaken: script.turnsTaken ?? 1,
    };
  });

  const front = pickTiles(set, parseKinds(script.front ?? ''), used);
  const back = pickTiles(set, parseKinds(script.back ?? ''), used);
  const leftovers = Array.from({ length: set.size }, (_, i) => i).filter(
    (t) => !used.has(t) && set.roleOf[set.kindOf[t]!] !== 'flower' && !jokerIds.includes(t),
  );
  const filler = leftovers.slice(0, script.filler ?? leftovers.length);
  const wallTiles = [...front, ...filler, ...[...back].reverse()];

  const turnHand = players[turn]!.concealed;
  return {
    dealer,
    dealerStreak: script.dealerStreak ?? 0,
    seatWinds: seatWinds(dealer),
    wall: { tiles: wallTiles, front: 0, back: wallTiles.length, reserved: 0 },
    wallBreak: { dice: [1, 1], wallSeat: 1, stack: 2, ringStartStack: 20, stacksPerWall: 18 },
    doubles: false,
    joker: {
      enabled: jokerKind !== undefined,
      ...(jokerKind !== undefined ? { kind: jokerKind, indicator } : {}),
      liveCopies: jokerKind !== undefined ? 3 : 0,
      indicatorInWall: false,
      flowersToDealer: [],
    },
    jokerIds,
    players,
    turn,
    step: 'turn',
    turnSource: script.turnSource ?? 'draw',
    drawnTile: turnHand[turnHand.length - 1] ?? null,
    claim: null,
    lastDiscard: null,
    tableDiscards: script.tableDiscards ?? 8,
    ledger: [],
    result: null,
  };
}

/** Tile id in `seat`'s concealed hand with the given notation kind (first match). */
export function tileIn(state: HandState, rules: RulesConfig, seat: Seat, code: string): TileId {
  const set = buildTileSet(rules);
  const kind = parseKinds(code)[0]!;
  const id = state.players[seat]!.concealed.find((t) => set.kindOf[t] === kind);
  if (id === undefined) throw new Error(`seat ${seat} has no ${code}`);
  return id;
}
