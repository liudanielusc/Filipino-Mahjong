// The hand state machine. apply() is the only way state changes: it checks the action against
// legalActions(), works on a deep copy, and returns the new state plus events for the UI.
//
// Flow: turn (draw done) → discard → claim window → [win | kang/pung/chow | next player's draw] …
// Declarations on a player's own turn: búnot, secret, sagása (which opens a rob window), Beauty/NEWS.

import { DRAGON_KINDS, WIND_KINDS } from '../../rules/catalog';
import type { InstantId, RulesConfig } from '../../rules/schema';
import type { TileId } from '../../rules/tileset';
import { instantPayments } from '../instants';
import { type Seat, nextSeat, turnDistance } from '../seating';
import { drawBack, drawFront, isExhausted } from '../wall';
import { actionKey, claimOptions, legalActions } from './legal';
import { type Ctx, ctxFor, isFlower, kindOf, pickTilesForKinds, readingsFor } from './query';
import { type Action, type HandEvent, type HandState, IllegalActionError, type Meld, type WinMethod, type WinRecord } from './types';

export interface ApplyResult {
  state: HandState;
  events: HandEvent[];
}

export function apply(state: HandState, rules: RulesConfig, action: Action): ApplyResult {
  const legal = legalActions(state, rules, action.seat);
  const key = actionKey(action);
  const match = legal.find((a) => actionKey(a) === key);
  if (!match) throw new IllegalActionError(`Illegal action ${key} (step ${state.step}, turn ${state.turn})`, action);

  const s = structuredClone(state);
  const ctx = ctxFor(rules);
  const ev: HandEvent[] = [];
  const a = match; // use the engine's own copy (canonical tile choices)

  switch (a.type) {
    case 'discard':
      doDiscard(s, ctx, a.seat, a.tile, ev);
      break;
    case 'selfDrawWin':
      endWithWins(s, ctx, [a.seat], s.turnSource === 'deal' ? 'bisaklat' : 'selfDraw', s.drawnTile ?? s.players[a.seat]!.concealed.at(-1)!, undefined, ev);
      break;
    case 'secret': {
      const tiles = pickTilesForKinds(s, ctx, a.seat, [a.kind, a.kind, a.kind, a.kind], rules.joker.allowInSecretKang)!;
      takeFromHand(s, a.seat, tiles);
      addMeld(s, a.seat, { type: 'secret', tiles }, ev);
      payInstant(s, ctx, 'secret', a.seat, ev);
      giftDraw(s, ctx, a.seat, ev);
      break;
    }
    case 'sagasa': {
      const options = rules.kang.robAdded ? claimOptions(s, rules, a.seat, s.drawnTile!, 'rob') : {};
      if (Object.keys(options).length > 0) {
        openWindow(s, 'rob', s.drawnTile!, a.seat, options, ev, { seat: a.seat, meldIndex: a.meldIndex });
      } else {
        completeSagasa(s, ctx, a.seat, a.meldIndex, ev);
      }
      break;
    }
    case 'beauty':
    case 'news': {
      const kinds = a.type === 'beauty' ? DRAGON_KINDS : WIND_KINDS;
      const tiles = pickTilesForKinds(s, ctx, a.seat, kinds, false)!;
      takeFromHand(s, a.seat, tiles);
      addMeld(s, a.seat, { type: a.type, tiles }, ev);
      payInstant(s, ctx, a.type, a.seat, ev);
      if (a.type === 'news') giftDraw(s, ctx, a.seat, ev);
      break;
    }
    case 'claimWin':
    case 'kang':
    case 'pung':
    case 'chow':
    case 'pass':
      s.claim!.responses[a.seat] = a;
      if (allResponded(s)) resolveWindow(s, ctx, ev);
      break;
  }
  return { state: s, events: ev };
}

// ------------------------------------------------------------------ helpers

function takeFromHand(s: HandState, seat: Seat, tiles: readonly TileId[]): void {
  const p = s.players[seat]!;
  for (const t of tiles) {
    const i = p.concealed.indexOf(t);
    if (i < 0) throw new Error(`Tile ${t} is not in seat ${seat}'s hand`);
    p.concealed.splice(i, 1);
  }
}

function addMeld(s: HandState, seat: Seat, meld: Meld, ev: HandEvent[]): void {
  s.players[seat]!.melds.push(meld);
  ev.push({ type: 'meld', seat, meld: structuredClone(meld) });
}

function payInstant(s: HandState, ctx: Ctx, reason: InstantId, seat: Seat, ev: HandEvent[], payers?: Seat[]): void {
  const payments = instantPayments(ctx.rules, reason, seat, s.doubles, payers);
  if (payments.length === 0) return;
  s.ledger.push(...payments);
  ev.push({ type: 'instant', reason, seat, payments });
}

function endDraw(s: HandState, ev: HandEvent[]): void {
  s.result = { kind: 'draw', reason: 'wallExhausted' };
  s.step = 'ended';
  s.claim = null;
  ev.push({ type: 'exhausted' });
}

/**
 * Draw for `seat` from the draw wall or (for a gift) the flower wall, replacing flowers from the
 * flower wall. Ends the hand as a draw if the wall runs out. Returns false when the hand ended.
 */
function drawFor(s: HandState, ctx: Ctx, seat: Seat, from: 'wall' | 'gift', ev: HandEvent[]): boolean {
  const p = s.players[seat]!;
  let t = from === 'wall' ? drawFront(s.wall) : drawBack(s.wall);
  if (t === null) {
    endDraw(s, ev);
    return false;
  }
  ev.push({ type: 'draw', seat, tile: t, from });
  while (isFlower(ctx, t)) {
    p.flowers.push(t);
    p.everHadFlower = true;
    if (!p.thirteenFlowersPaid && p.flowers.length >= 13) {
      p.thirteenFlowersPaid = true;
      payInstant(s, ctx, 'thirteenFlowers', seat, ev);
    }
    const r = drawBack(s.wall);
    ev.push({ type: 'flower', seat, flower: t, replacement: r });
    if (r === null) {
      endDraw(s, ev);
      return false;
    }
    t = r;
  }
  p.concealed.push(t);
  s.turn = seat;
  s.step = 'turn';
  s.turnSource = from === 'wall' ? 'draw' : 'gift';
  s.drawnTile = t;
  s.claim = null;
  return true;
}

const giftDraw = (s: HandState, ctx: Ctx, seat: Seat, ev: HandEvent[]) => drawFor(s, ctx, seat, 'gift', ev);

function nextTurn(s: HandState, ctx: Ctx, seat: Seat, ev: HandEvent[]): void {
  if (isExhausted(s.wall)) endDraw(s, ev);
  else drawFor(s, ctx, seat, 'wall', ev);
}

function openWindow(
  s: HandState,
  kind: 'discard' | 'rob',
  tile: TileId,
  from: Seat,
  options: Partial<Record<Seat, Action[]>>,
  ev: HandEvent[],
  sagasa?: { seat: Seat; meldIndex: number },
): void {
  s.step = 'claims';
  s.claim = { kind, tile, from, options, responses: {}, ...(sagasa ? { sagasa } : {}) };
  ev.push({ type: 'claimWindow', seats: Object.keys(options).map(Number) as Seat[], tile, kind });
}

function doDiscard(s: HandState, ctx: Ctx, seat: Seat, tile: TileId, ev: HandEvent[]): void {
  const p = s.players[seat]!;
  takeFromHand(s, seat, [tile]);
  p.discards.push(tile);
  p.turnsTaken++;
  s.tableDiscards++;
  s.lastDiscard = { seat, tile };
  s.drawnTile = null;
  ev.push({ type: 'discard', seat, tile });
  const options = claimOptions(s, ctx.rules, seat, tile, 'discard');
  if (Object.keys(options).length === 0) nextTurn(s, ctx, nextSeat(seat), ev);
  else openWindow(s, 'discard', tile, seat, options, ev);
}

function allResponded(s: HandState): boolean {
  const c = s.claim!;
  return Object.keys(c.options).every((seat) => c.responses[Number(seat) as Seat] !== undefined);
}

function resolveWindow(s: HandState, ctx: Ctx, ev: HandEvent[]): void {
  const c = s.claim!;
  const responses = Object.values(c.responses) as Action[];
  const byDistance = (x: Action, y: Action) => turnDistance(c.from, x.seat) - turnDistance(c.from, y.seat);

  const wins = responses.filter((r) => r.type === 'claimWin').sort(byDistance);
  if (wins.length > 0) {
    const winners = ctx.rules.claims.multipleWin === 'all' ? wins.map((w) => w.seat) : [wins[0]!.seat];
    if (c.kind === 'rob') {
      ev.push({ type: 'robbed', seat: winners[0]!, from: c.from, tile: c.tile });
      takeFromHand(s, c.from, [c.tile]);
    } else {
      s.players[c.from]!.discards.pop();
    }
    endWithWins(s, ctx, winners, c.kind === 'rob' ? 'robbedSagasa' : 'discard', c.tile, c.from, ev, true);
    return;
  }

  if (c.kind === 'rob') {
    completeSagasa(s, ctx, c.sagasa!.seat, c.sagasa!.meldIndex, ev);
    return;
  }

  const meldClaim =
    responses.filter((r) => r.type === 'kang' || r.type === 'pung').sort(byDistance)[0] ??
    responses.find((r) => r.type === 'chow');
  if (!meldClaim) {
    nextTurn(s, ctx, nextSeat(c.from), ev);
    return;
  }

  const seat = meldClaim.seat;
  const tile = c.tile;
  const k = kindOf(ctx, tile);
  const allowJ = ctx.rules.joker.allowInClaims;
  s.players[c.from]!.discards.pop();
  s.lastDiscard = null;
  s.claim = null;

  if (meldClaim.type === 'kang') {
    const p = s.players[seat]!;
    const pungIndex = p.melds.findIndex((m) => m.type === 'pung' && kindOf(ctx, m.tiles[0]!) === k);
    const fresh = pickTilesForKinds(s, ctx, seat, [k, k, k], allowJ);
    if (fresh) {
      takeFromHand(s, seat, fresh);
      addMeld(s, seat, { type: 'kang', tiles: [...fresh, tile], claimedFrom: c.from, claimedTile: tile }, ev);
      payInstant(s, ctx, 'kang', seat, ev, ctx.rules.kang.claimedPaidBy === 'discarder' ? [c.from] : undefined);
    } else {
      const m = p.melds[pungIndex]!;
      m.type = 'sagasa';
      m.tiles.push(tile);
      m.addedTile = tile;
      ev.push({ type: 'meld', seat, meld: structuredClone(m) });
      payInstant(s, ctx, 'sagasa', seat, ev);
    }
    giftDraw(s, ctx, seat, ev);
    return;
  }

  const used = meldClaim.type === 'chow' ? meldClaim.tiles : pickTilesForKinds(s, ctx, seat, [k, k], allowJ)!;
  takeFromHand(s, seat, used);
  const tiles = [...used, tile].sort((x, y) => kindOf(ctx, x) - kindOf(ctx, y) || x - y);
  addMeld(s, seat, { type: meldClaim.type === 'chow' ? 'chow' : 'pung', tiles, claimedFrom: c.from, claimedTile: tile }, ev);
  s.turn = seat;
  s.step = 'turn';
  s.turnSource = 'claim';
  s.drawnTile = null;
}

function completeSagasa(s: HandState, ctx: Ctx, seat: Seat, meldIndex: number, ev: HandEvent[]): void {
  const tile = s.drawnTile!;
  takeFromHand(s, seat, [tile]);
  const m = s.players[seat]!.melds[meldIndex]!;
  m.type = 'sagasa';
  m.tiles.push(tile);
  m.addedTile = tile;
  s.claim = null;
  s.step = 'turn';
  ev.push({ type: 'meld', seat, meld: structuredClone(m) });
  payInstant(s, ctx, 'sagasa', seat, ev);
  giftDraw(s, ctx, seat, ev);
}

function endWithWins(
  s: HandState,
  ctx: Ctx,
  winners: Seat[],
  method: WinMethod,
  winningTile: TileId,
  from: Seat | undefined,
  ev: HandEvent[],
  tileFromOutside = false,
): void {
  const lastTile = isExhausted(s.wall);
  const onGift = s.turnSource === 'gift' && (method === 'selfDraw');
  const wins: WinRecord[] = winners.map((seat) => {
    if (tileFromOutside) s.players[seat]!.concealed.push(winningTile);
    const readings = readingsFor(s, ctx, seat, method === 'selfDraw' || method === 'bisaklat' ? 'self' : 'discard');
    if (tileFromOutside && winners.length > 1) s.players[seat]!.concealed.pop(); // only the first keeps the physical tile
    const win: WinRecord = { seat, method, winningTile, onGift, lastTile, tableDiscards: s.tableDiscards, readings };
    if (from !== undefined) win.from = from;
    return win;
  });
  if (tileFromOutside && winners.length > 1) s.players[winners[0]!]!.concealed.push(winningTile);
  s.result = { kind: 'win', wins };
  s.step = 'ended';
  s.claim = null;
  for (const win of wins) ev.push({ type: 'win', win });
}
