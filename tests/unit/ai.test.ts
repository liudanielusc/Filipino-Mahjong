import { describe, expect, it } from 'vitest';
import { aiAction, decide, discardDanger, makeCtx, maxThreat } from '../../src/ai';
import { actionKey, apply, legalActions, seatsToAct } from '../../src/engine/hand';
import { applyMatchAction, createMatch } from '../../src/engine/match';
import { createRng } from '../../src/engine/rng';
import { viewFor } from '../../src/engine/view';
import { CLASSIC_NO_JOKER, PINOY_STANDARD } from '../../src/rules/presets';
import { buildTileSet } from '../../src/rules/tileset';
import { parseKinds } from '../../src/engine/notation';
import { heuristicChoice } from '../helpers/bots';
import { buildHand, tileIn } from '../helpers/handBuilder';

const R = CLASSIC_NO_JOKER;
const kindOfTile = (t: number) => buildTileSet(R).kindOf[t];

describe('AI legality and information', () => {
  it('always returns one of the legal actions, at every level, in real games', () => {
    let m = createMatch(PINOY_STANDARD, 'ai-legal');
    const rng = createRng('ai-legal');
    for (let step = 0; step < 1500; step++) {
      if (m.phase === 'handOver') m = applyMatchAction(m, { type: 'nextHand' }).match;
      if (m.phase === 'matchOver') m = createMatch(PINOY_STANDARD, `ai-legal-${step}`);
      for (const seat of seatsToAct(m.hand, m.rules)) {
        for (const level of ['easy', 'medium', 'hard'] as const) {
          const a = aiAction(m.hand, m.rules, seat, level, createRng(`${step}-${seat}-${level}`));
          expect(legalActions(m.hand, m.rules, seat).map(actionKey)).toContain(actionKey(a));
        }
      }
      const seat = seatsToAct(m.hand, m.rules)[0]!;
      m = applyMatchAction(m, heuristicChoice(m.hand, m.rules, seat, rng)).match;
    }
  });

  it('decides from public information only: hidden tiles do not change its choice', () => {
    const m = createMatch(PINOY_STANDARD, 'ai-hidden');
    const s = m.hand;
    const before = aiAction(s, m.rules, s.turn, 'hard', createRng('x'));
    const shuffled = structuredClone(s);
    // reverse the live wall and swap two opponents' concealed hands: nothing the AI may see changes
    shuffled.wall.tiles = [...shuffled.wall.tiles.slice(0, shuffled.wall.front), ...shuffled.wall.tiles.slice(shuffled.wall.front, shuffled.wall.back).reverse(), ...shuffled.wall.tiles.slice(shuffled.wall.back)];
    const a = (s.turn + 1) % 4, b = (s.turn + 2) % 4;
    const pa = shuffled.players[a]!.concealed, pb = shuffled.players[b]!.concealed;
    if (pa.length === pb.length) [shuffled.players[a]!.concealed, shuffled.players[b]!.concealed] = [pb, pa];
    expect(aiAction(shuffled, m.rules, s.turn, 'hard', createRng('x'))).toEqual(before);
  });
});

describe('AI choices', () => {
  it('takes a win when offered', () => {
    const s = buildHand({ rules: R, hands: ['123m 456m 789m 123p 456p 77s', '', '', ''] });
    for (const level of ['easy', 'medium', 'hard'] as const) expect(aiAction(s, R, 0, level, createRng('w')).type).toBe('selfDrawWin');
  });

  it('discards the isolated tile', () => {
    const s = buildHand({ rules: R, hands: ['123m 456m 789m 123p 45p 77s 9s', '', '', ''] });
    for (const level of ['medium', 'hard'] as const) {
      const a = aiAction(s, R, 0, level, createRng('d'));
      expect(a.type === 'discard' && kindOfTile(a.tile)).toBe(parseKinds('9s')[0]);
    }
  });

  it('prefers the discard that keeps more live tiles (ukeire)', () => {
    // 1-shanten either way; dropping the 1p keeps the 45p two-sided wait instead of the 13p closed one
    const s = buildHand({ rules: R, hands: ['123m 456m 789m 123s 45p 13p 9s 9s', '', '', ''].map((h, i) => (i === 0 ? h.replace('9s 9s', '99s') : h)) as [string, string, string, string] });
    const a = aiAction(s, R, 0, 'medium', createRng('u'));
    expect(a.type).toBe('discard');
    expect([parseKinds('1p')[0], parseKinds('3p')[0]]).toContain(a.type === 'discard' ? kindOfTile(a.tile) : -1);
  });

  it('claims a pung that brings it closer, and passes on one that does not', () => {
    const helpful = buildHand({ rules: R, hands: ['5p 111s', '123m 456m 789m 55p 77p 9s 9s 1s 2s'.replace('9s 9s', '99s'), '', ''] });
    const s1 = apply(helpful, R, { type: 'discard', seat: 0, tile: tileIn(helpful, R, 0, '5p') }).state;
    expect(decide(viewFor(s1, 1), legalActions(s1, R, 1), R, 'medium', createRng('c')).action.type).toBe('pung');

    // ready on 5s with 55p as the eye: punging the 5p leaves it just as ready, so it passes
    const ready = buildHand({ rules: R, hands: ['5p 111s', '123m 456m 789m 123p 55p 4s 6s', '', ''] });
    const s2 = apply(ready, R, { type: 'discard', seat: 0, tile: tileIn(ready, R, 0, '5p') }).state;
    const legal = legalActions(s2, R, 1);
    expect(legal.map((a) => a.type)).toEqual(['pung', 'pass']);
    expect(decide(viewFor(s2, 1), legal, R, 'medium', createRng('c')).action.type).toBe('pass');
    expect(decide(viewFor(s2, 1), legal, R, 'easy', createRng('c')).action.type).not.toBe('claimWin');
  });

  it('Hard plays safe against a threatening table when far from ready; Medium does not care', () => {
    // seat 0 is scattered; seat 1 has three exposed melds late in the hand and threw 9p
    const s = buildHand({
      rules: R,
      hands: ['1m 4m 7m 2p 5p 8p 3s 6s 9s 1p 9p 5m 2s 7p 4s 8m 6p', '9s 9s', '', ''],
      melds: { 1: [{ type: 'pung', tiles: '111m' }, { type: 'pung', tiles: '222s' }, { type: 'chow', tiles: '345m' }, { type: 'pung', tiles: '888s' }] },
      discards: { 1: '9p 4p' },
      tableDiscards: 60,
      filler: 15,
    });
    const view = viewFor(s, 0);
    const ctx = makeCtx(view, R);
    expect(maxThreat(ctx)).toBeGreaterThan(0.5);
    const dangerOf = (a: ReturnType<typeof aiAction>) => (a.type === 'discard' ? discardDanger(ctx, kindOfTile(a.tile)!) : NaN);
    const safest = Math.min(...s.players[0]!.concealed.map((t) => discardDanger(ctx, kindOfTile(t)!)));
    const hard = aiAction(s, R, 0, 'hard', createRng('h'));
    expect(dangerOf(hard)).toBeCloseTo(safest, 5); // e.g. the 9p seat 1 already threw, or the last 1m
    expect([parseKinds('9p')[0], parseKinds('1m')[0]]).toContain(hard.type === 'discard' ? kindOfTile(hard.tile) : -1);
    const medium = aiAction(s, R, 0, 'medium', createRng('h'));
    expect(dangerOf(medium)).toBeGreaterThanOrEqual(dangerOf(hard));
  });
});
