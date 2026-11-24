// Invariants that must hold after every action, checked by fuzz runs and simulations.

import { ctxFor, effectiveSize, handInput, seatsToAct } from '../../src/engine/hand';
import type { MatchState } from '../../src/engine/match';
import { liveTiles } from '../../src/engine/wall';
import { buildTileSet } from '../../src/rules/tileset';

/**
 * Independent check of every winning reading: its tiles must be exactly the winner's concealed
 * naturals plus jokers, every chow must be three consecutive tiles of one suit, every pung three of
 * a kind, and the shape must have the right number of sets and pairs.
 */
export function checkWinReadings(m: MatchState): void {
  const s = m.hand;
  if (s.result?.kind !== 'win') return;
  for (const w of s.result.wins) {
    const ctx = ctxFor(m.rules);
    const input = handInput(s, ctx, w.seat, null, w.method === 'selfDraw' || w.method === 'bisaklat' ? 'self' : 'discard');
    const naturals = [...input.naturals];
    if (s.result.wins.length > 1 && w !== s.result.wins[0]) naturals.push(ctx.tiles.kindOf[w.winningTile]!);
    const want = new Map<number, number>();
    naturals.forEach((k) => want.set(k, (want.get(k) ?? 0) + 1));
    for (const r of w.readings) {
      const got = new Map<number, number>();
      let jokers = 0;
      const add = (k: number | null, isJoker: boolean) => {
        if (isJoker) jokers++;
        else got.set(k!, (got.get(k!) ?? 0) + 1);
      };
      for (const set of r.sets) {
        set.kinds.forEach((k, i) => add(k, set.jokers[i]!));
        const ks = set.kinds;
        if (set.type === 'pung' && !(ks[0] === ks[1] && ks[1] === ks[2])) throw new Error('pung of different kinds');
        if (set.type === 'chow') {
          const [a = -9, b, c = -9] = ks as number[];
          if (!(b === a + 1 && c === a + 2 && a < 27 && Math.floor(a / 9) === Math.floor(c / 9))) throw new Error('bad chow');
        }
      }
      for (const p of r.pairs) {
        for (let i = 0; i < 2; i++) add(p.kind, i < p.jokers);
      }
      const shapeOk =
        r.shape === 'standard' ? r.sets.length + r.exposed.length === 5 && r.pairs.length === 1 : r.pairs.length === 7 && r.sets.length + r.exposed.length === 1;
      if (!shapeOk) throw new Error(`bad ${r.shape} shape`);
      if (jokers !== input.jokers) throw new Error(`reading uses ${jokers} jokers, hand has ${input.jokers}`);
      for (const [k, n] of [...want, ...got]) {
        if ((want.get(k) ?? 0) !== (got.get(k) ?? 0)) throw new Error(`reading and hand disagree on kind ${k}`);
      }
    }
  }
}

/** Every win in the last hand was scored and paid: positive value, paid by the others, tódas discarder paying most. */
export function checkSettlement(m: MatchState): void {
  const last = m.history[m.history.length - 1];
  if (!last || last.result.kind !== 'win') return;
  if (last.scores.length !== last.result.wins.length) throw new Error('a win was not scored');
  for (const sc of last.scores) {
    if (sc.handValue <= 0) throw new Error('a win scored nothing');
    if (m.rules.scoring.minHandValue > 0 && sc.handValue + sc.flatValue < m.rules.scoring.minHandValue) throw new Error('a win below the minimum was allowed');
    if (m.rules.scoring.cap !== null && sc.handValue > m.rules.scoring.cap) throw new Error('the cap was exceeded');
    const paid = last.payments.filter((p) => p.reason === 'win' && p.to === sc.seat);
    if (paid.length !== 3 || paid.some((p) => p.from === sc.seat || p.amount <= 0)) throw new Error('a winner was not paid by all three others');
    if (sc.from !== undefined && m.rules.dealer.bonus === 0) {
      const disc = paid.find((p) => p.from === sc.from)!.amount;
      if (paid.some((p) => p.amount > disc)) throw new Error('someone paid more than the discarder');
    }
  }
}

export function checkMatchInvariants(m: MatchState): void {
  if (m.phase === 'handOver') {
    checkWinReadings(m);
    checkSettlement(m);
  }
  const fail = (msg: string) => {
    throw new Error(`Invariant broken (hand ${m.progress.handNumber}, phase ${m.phase}): ${msg}`);
  };
  const s = m.hand;
  const rules = m.rules;
  const tiles = buildTileSet(rules);

  // every tile is somewhere, exactly once
  const all = [
    ...s.players.flatMap((p) => [...p.concealed, ...p.melds.flatMap((x) => x.tiles), ...p.flowers, ...p.discards]),
    ...liveTiles(s.wall),
    ...(s.joker.indicator !== undefined && !s.joker.indicatorInWall ? [s.joker.indicator] : []),
  ];
  if (all.length !== tiles.size) fail(`${all.length} tiles accounted for, expected ${tiles.size}`);
  if (new Set(all).size !== all.length) fail('a tile is in two places');

  const isFlower = (t: number) => tiles.roleOf[tiles.kindOf[t]!] === 'flower';
  s.players.forEach((p, seat) => {
    if (p.concealed.some(isFlower) || p.melds.some((x) => x.tiles.some(isFlower))) fail(`seat ${seat} holds a flower in play`);
    if (!p.flowers.every(isFlower)) fail(`seat ${seat} has a non-flower among flowers`);
    // (a joker may only be discarded under 'forbidden' when the hand held nothing else; that is checked in hand.test.ts)
    if (!rules.joker.allowInClaims && !rules.joker.allowInSecretKang && p.melds.some((x) => x.tiles.some((t) => s.jokerIds.includes(t)))) {
      fail(`seat ${seat} has a joker in an exposed meld`);
    }
    const size = effectiveSize(p);
    if (s.step === 'turn') {
      const want = seat === s.turn ? 17 : 16;
      if (size !== want) fail(`seat ${seat} holds ${size} on a turn step, expected ${want}`);
    } else if (s.step === 'claims') {
      const want = s.claim?.kind === 'rob' && seat === s.claim.from ? 17 : 16;
      if (size !== want) fail(`seat ${seat} holds ${size} during claims, expected ${want}`);
    } else if (s.result?.kind === 'win') {
      const winner = s.result.wins[0]!.seat;
      const want = seat === winner ? 17 : 16;
      if (size !== want) fail(`seat ${seat} holds ${size} after the win, expected ${want}`);
    }
  });

  if (m.phase === 'playing' && seatsToAct(s, rules).length === 0) fail('nobody can act');
  if (m.phase !== 'playing' && s.step !== 'ended') fail('hand not ended between hands');
  for (const p of s.ledger) if (p.amount <= 0 || p.from === p.to) fail('bad payment');
  if (m.balances.reduce((a, b) => a + b, 0) !== 0) fail('balances do not sum to zero');
  if (m.history.length !== m.progress.handsPlayed + (m.phase === 'handOver' ? 1 : 0)) fail('history and progress disagree');
}
