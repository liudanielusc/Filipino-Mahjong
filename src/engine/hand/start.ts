// Turn a finished HandSetup into the playable HandState: the máno holds 17 tiles and acts first.

import type { RulesConfig } from '../../rules/schema';
import { buildTileSet } from '../../rules/tileset';
import { type HandSetup, jokerTileIds } from '../setup';
import type { HandState } from './types';

export function startHand(setup: HandSetup, rules: RulesConfig, dealerStreak = 0): HandState {
  const tiles = buildTileSet(rules);
  const dealerHand = setup.players[setup.dealer]!.concealed;
  return structuredClone({
    dealer: setup.dealer,
    dealerStreak,
    seatWinds: setup.seatWinds,
    wall: setup.wall,
    wallBreak: setup.wallBreak,
    doubles: setup.doubles,
    joker: setup.joker,
    jokerIds: jokerTileIds(setup, tiles),
    players: setup.players.map((p) => ({
      concealed: p.concealed,
      melds: [],
      flowers: p.flowers,
      discards: [],
      everHadFlower: p.everHadFlower,
      thirteenFlowersPaid: p.thirteenFlowersPaid,
      turnsTaken: 0,
    })),
    turn: setup.dealer,
    step: 'turn',
    turnSource: 'deal',
    drawnTile: dealerHand[dealerHand.length - 1] ?? null,
    claim: null,
    lastDiscard: null,
    tableDiscards: 0,
    ledger: setup.instants,
    result: null,
  } satisfies HandState);
}
