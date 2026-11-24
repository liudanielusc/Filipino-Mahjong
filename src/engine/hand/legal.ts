// legalActions(): the only source of "what can this seat do now". The reducer re-checks every
// incoming action against this list, so neither the UI nor the AI can make an illegal move.

import { DRAGON_KINDS, type Kind, WIND_KINDS, isSuited } from '../../rules/catalog';
import type { RulesConfig } from '../../rules/schema';
import type { TileId } from '../../rules/tileset';
import { type Seat, chowClaimant } from '../seating';
import { type Ctx, canWin, ctxFor, drawable, isJokerTile, kindOf, pickTilesForKinds } from './query';
import type { Action, HandState } from './types';

export function legalActions(s: HandState, rules: RulesConfig, seat: Seat): Action[] {
  if (s.step === 'ended') return [];
  const ctx = ctxFor(rules);
  if (s.step === 'claims') {
    const opts = s.claim?.options[seat];
    if (!opts || s.claim!.responses[seat]) return [];
    return [...opts, { type: 'pass', seat }];
  }
  if (seat !== s.turn) return [];
  return turnActions(s, ctx, seat);
}

function turnActions(s: HandState, ctx: Ctx, seat: Seat): Action[] {
  const { rules } = ctx;
  const p = s.players[seat]!;
  const out: Action[] = [];
  const canDeclare = s.turnSource !== 'claim';
  const giftAvailable = drawable(s) > 0;

  if (canDeclare && canWin(s, ctx, seat, null, 'self', s.turnSource === 'deal' ? 'bisaklat' : 'selfDraw')) {
    out.push({ type: 'selfDrawWin', seat });
  }

  if (canDeclare && giftAvailable) {
    // secret: four of a kind held concealed
    const kinds = new Set(p.concealed.filter((t) => !isJokerTile(s, t)).map((t) => kindOf(ctx, t)));
    for (const k of [...kinds].sort((a, b) => a - b)) {
      if (pickTilesForKinds(s, ctx, seat, [k, k, k, k], rules.joker.allowInSecretKang)) out.push({ type: 'secret', seat, kind: k });
    }
    // sagása: the tile just drawn matches one of the player's exposed pungs
    const drawn = s.drawnTile;
    if ((s.turnSource === 'draw' || s.turnSource === 'gift') && drawn !== null && !isJokerTile(s, drawn)) {
      p.melds.forEach((m, meldIndex) => {
        if (m.type === 'pung' && kindOf(ctx, m.tiles[0]!) === kindOf(ctx, drawn)) out.push({ type: 'sagasa', seat, meldIndex });
      });
    }
  }

  if (p.turnsTaken === 0) {
    if (rules.visayan.beauty && pickTilesForKinds(s, ctx, seat, DRAGON_KINDS, false)) out.push({ type: 'beauty', seat });
    if (rules.visayan.news && giftAvailable && pickTilesForKinds(s, ctx, seat, WIND_KINDS, false)) out.push({ type: 'news', seat });
  }

  let discardable = p.concealed.filter((t) => rules.joker.discard !== 'forbidden' || !isJokerTile(s, t));
  // A hand of nothing but jokers (possible after a claim) must still discard: the forced joker
  // discard is dead, so it cannot be claimed (see claimOptions).
  if (discardable.length === 0) discardable = [...p.concealed];
  for (const tile of [...discardable].sort((a, b) => a - b)) out.push({ type: 'discard', seat, tile });
  return out;
}

/** Claims each other seat may make on a discard (or, for a rob window, only wins). */
export function claimOptions(s: HandState, rules: RulesConfig, from: Seat, tile: TileId, kind: 'discard' | 'rob'): Partial<Record<Seat, Action[]>> {
  const ctx = ctxFor(rules);
  const out: Partial<Record<Seat, Action[]>> = {};
  // A discarded joker is dead under 'allowedDead', and also when it was a forced discard.
  if (kind === 'discard' && isJokerTile(s, tile) && rules.joker.discard !== 'allowed') return out;
  const k = kindOf(ctx, tile);
  const allowJ = rules.joker.allowInClaims;
  const giftAvailable = drawable(s) > 0;

  for (let d = 1; d <= 3; d++) {
    const seat = ((from + d) % 4) as Seat;
    const opts: Action[] = [];
    if (canWin(s, ctx, seat, tile, 'discard', kind === 'rob' ? 'robbedSagasa' : 'discard', from)) opts.push({ type: 'claimWin', seat });
    if (kind === 'discard') {
      const canNewKang = giftAvailable && pickTilesForKinds(s, ctx, seat, [k, k, k], allowJ) !== null;
      const canUpgrade =
        giftAvailable && rules.kang.addFromDiscard && s.players[seat]!.melds.some((m) => m.type === 'pung' && kindOf(ctx, m.tiles[0]!) === k);
      if (canNewKang || canUpgrade) opts.push({ type: 'kang', seat });
      if (pickTilesForKinds(s, ctx, seat, [k, k], allowJ)) opts.push({ type: 'pung', seat });
      if (seat === chowClaimant(from)) opts.push(...chowActions(s, ctx, seat, k, allowJ));
    }
    if (opts.length) out[seat] = opts;
  }
  return out;
}

function chowActions(s: HandState, ctx: Ctx, seat: Seat, k: Kind, allowJ: boolean): Action[] {
  if (!isSuited(k)) return [];
  const r = k % 9;
  const patterns: [number, number][] = [[-2, -1], [-1, 1], [1, 2]];
  const out: Action[] = [];
  for (const [a, b] of patterns) {
    if (r + a < 0 || r + b > 8) continue;
    const tiles = pickTilesForKinds(s, ctx, seat, [k + a, k + b], allowJ);
    if (tiles) out.push({ type: 'chow', seat, tiles: [tiles[0]!, tiles[1]!].sort((x, y) => x - y) as [TileId, TileId] });
  }
  return out;
}

/** Stable identity of an action, used to match an incoming action against the legal list. */
export function actionKey(a: Action): string {
  switch (a.type) {
    case 'discard':
      return `discard:${a.seat}:${a.tile}`;
    case 'secret':
      return `secret:${a.seat}:${a.kind}`;
    case 'sagasa':
      return `sagasa:${a.seat}:${a.meldIndex}`;
    case 'chow':
      return `chow:${a.seat}:${[...a.tiles].sort((x, y) => x - y).join(',')}`;
    default:
      return `${a.type}:${a.seat}`;
  }
}
