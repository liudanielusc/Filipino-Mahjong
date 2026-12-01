// Structural integrity checks for a loaded match (QA-02). A save that parses as JSON but was edited,
// truncated or corrupted must be rejected before the game touches it, never crash the table.

import { legalActions } from '../engine/hand';
import type { MatchState } from '../engine/match';
import { SEATS } from '../engine/seating';
import { buildTileSet } from '../rules/tileset';
import { SaveError } from './save';

const isInt = (v: unknown): v is number => Number.isInteger(v);
const intArray = (v: unknown): v is number[] => Array.isArray(v) && v.every(isInt);

export function checkMatchIntegrity(m: MatchState): void {
  const fail = (why: string): never => {
    throw new SaveError(`The saved game is damaged (${why}).`);
  };
  if (!m || typeof m !== 'object') fail('no match');
  if (!['playing', 'handOver', 'matchOver'].includes(m.phase)) fail('phase');
  if (!intArray(m.balances) || m.balances.length !== 4) fail('balances');
  if (m.balances.reduce((a, b) => a + b, 0) !== 0) fail('balances do not sum to zero');
  if (!Array.isArray(m.history) || !Array.isArray(m.actionLog)) fail('history');
  if (!intArray(m.rng) || m.rng.length !== 4) fail('random state');

  const h = m.hand;
  if (!h || !Array.isArray(h.players) || h.players.length !== 4) fail('players');
  if (!SEATS.includes(h.dealer) || !SEATS.includes(h.turn)) fail('seats');
  if (!['turn', 'claims', 'ended'].includes(h.step)) fail('step');
  if (!h.wall || !intArray(h.wall.tiles) || !isInt(h.wall.front) || !isInt(h.wall.back)) fail('wall');
  if (h.wall.front < 0 || h.wall.back > h.wall.tiles.length || h.wall.front > h.wall.back) fail('wall pointers');
  if (!intArray(h.jokerIds)) fail('jokers');

  const tiles = buildTileSet(m.rules);
  const all: number[] = [...h.wall.tiles.slice(h.wall.front, h.wall.back)];
  for (const p of h.players) {
    if (!p || !intArray(p.concealed) || !intArray(p.flowers) || !intArray(p.discards) || !Array.isArray(p.melds)) fail('a player');
    for (const meld of p.melds) if (!meld || !intArray(meld.tiles)) fail('a meld');
    all.push(...p.concealed, ...p.flowers, ...p.discards, ...p.melds.flatMap((x) => x.tiles));
  }
  if (h.joker?.indicator !== undefined && !h.joker.indicatorInWall) all.push(h.joker.indicator);
  if (all.length !== tiles.size) fail(`${all.length} tiles instead of ${tiles.size}`);
  if (all.some((t) => t < 0 || t >= tiles.size)) fail('unknown tile');
  if (new Set(all).size !== all.length) fail('a tile appears twice');

  if (m.phase === 'playing') {
    if (h.step === 'ended') fail('hand state');
    // the engine must be able to work on this position, and someone must be able to move
    try {
      const movers = SEATS.filter((s) => legalActions(h, m.rules, s).length > 0);
      if (movers.length === 0) fail('nobody can move');
    } catch (e) {
      if (e instanceof SaveError) throw e;
      fail('the position cannot be played');
    }
  }
}
