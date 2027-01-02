// Ask the coach: a hand typed in gets the answer the same hand would get at the app's own table.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { aiAction } from '../../src/ai';
import { makeCtx, shanten, shapeOf } from '../../src/ai/features';
import { weighClaims, weighDiscards } from '../../src/ai/policy';
import { type Answer, EMPTY_QUESTION, type Question, ask, canLay, canPut, chance } from '../../src/coach/ask';
import { discardsOf } from '../../src/coach/review';
import { legalActions, seatsToAct } from '../../src/engine/hand';
import { applyMatchAction, createMatch } from '../../src/engine/match';
import { parseKinds } from '../../src/engine/notation';
import { createRng } from '../../src/engine/rng';
import { type PlayerView, viewFor } from '../../src/engine/view';
import { CLASSIC_NO_JOKER, PINOY_STANDARD, VISAYAN } from '../../src/rules/presets';
import type { RulesConfig } from '../../src/rules/schema';
import { buildTileSet } from '../../src/rules/tileset';
import { AskScreen } from '../../src/ui/practice/AskScreen';

const q = (hand: string, p: Partial<Question> = {}): Question => ({ ...EMPTY_QUESTION, hand: parseKinds(hand), ...p });
const is = <K extends Answer['is']>(a: Answer, k: K) => { expect(a.is).toBe(k); return a as Extract<Answer, { is: K }>; };

/** What a player would type in for a position at the app's own table. */
function typed(view: PlayerView, rules: RulesConfig): Question {
  const { kindOf, roleOf } = buildTileSet(rules);
  const kinds = (ts: readonly number[]) => ts.map((t) => kindOf[t]!).filter((k) => roleOf[k] === 'playable');
  const open = view.myHand.melds.map((m) => ({ type: m.type, kind: Math.min(...kinds(m.tiles)) }));
  const seen = view.players.flatMap((p, s) => [...kinds(p.discards), ...(s === view.seat ? [] : p.melds.flatMap((m) => kinds(m.tiles)))]);
  return { open, hand: kinds(view.myHand.concealed), flipped: view.jokerIndicator === undefined ? null : kindOf[view.jokerIndicator]!, seen, thrown: null };
}

describe('the same answer as at the app’s table', () => {
  for (const rules of [PINOY_STANDARD, CLASSIC_NO_JOKER]) {
    it(`over whole hands: ${rules.name}`, () => {
      let throws = 0, claims = 0;
      for (const seed of ['ask-1', 'ask-2', 'ask-3']) {
        let m = createMatch(rules, seed);
        const rng = createRng(seed), first = m.history.length;
        while (m.phase === 'playing' && m.history.length === first) {
          const seat = seatsToAct(m.hand, m.rules)[0]!, legal = legalActions(m.hand, m.rules, seat);
          const view = viewFor(m.hand, seat), ctx = makeCtx(view, m.rules), wins = legal.some((a) => a.type === 'selfDrawWin' || a.type === 'claimWin');
          const mine = typed(view, m.rules);
          if (!wins && m.hand.step === 'turn' && view.myHand.concealed.length % 3 === 2) {
            const a = is(ask(mine, m.rules), 'throw'), { rows } = weighDiscards(view, discardsOf(view, m.rules), m.rules);
            const own = new Map(rows.map((r) => [r.kind, r]));
            for (const o of a.options) { const r = own.get(o.kind); if (r) expect([o.away, o.useful]).toEqual([r.sh, r.useful]); }
            throws++;
          } else if (!wins && m.hand.step === 'claims' && view.claim?.kind === 'discard') {
            const t = buildTileSet(m.rules).kindOf[view.claim.tile]!;
            const at = mine.seen.indexOf(t);
            const thrown = { kind: t, left: (view.claim.from + 1) % 4 === seat };
            const a = is(ask({ ...mine, seen: at < 0 ? mine.seen : mine.seen.filter((_, i) => i !== at), thrown }, m.rules), 'claim');
            expect(a.now).toBe(shanten(ctx, shapeOf(ctx, view.myHand.concealed, view.myHand.melds)));
            expect(a.choice).toBe(weighClaims(view, legal, m.rules).choice.type);
            claims++;
          }
          m = applyMatchAction(m, aiAction(m.hand, m.rules, seat, 'medium', rng)).match;
        }
      }
      expect(throws).toBeGreaterThan(40);
      expect(claims).toBeGreaterThan(5);
    });
  }
});

describe('waiting', () => {
  const r = CLASSIC_NO_JOKER;
  const ready = '1m 2m 3m 4m 5m 6m 7m 8m 9m 2p 3p 4p 6s 7s 9p 9p';
  it('names every winning tile, what is left of it and what it is worth each way', () => {
    const a = is(ask(q(ready, { seen: parseKinds('5s 5s 8s') }), r), 'waiting');
    expect(a.away).toBe(0);
    expect(a.tiles.map((t) => [t.kind, t.left])).toEqual([[parseKinds('8s')[0], 3], [parseKinds('5s')[0], 2]]);
    expect(a.left).toBe(5);
    for (const t of a.tiles) { expect(t.drawn).toBeGreaterThan(0); expect(t.claimed).toBeGreaterThan(0); }
    expect(a.unseen).toBe(27 * 4 - 16 - 3);
    expect(a.next).toBeCloseTo(5 / 89, 10);
  });
  it('counts steps and useful tiles when it is not ready', () => {
    const a = is(ask(q('1m 2m 3m 4m 5m 6m 7m 8m 9m 2p 3p 6s 7s 9p 9p 1s'), r), 'waiting');
    expect(a.away).toBe(1);
    expect(a.tiles.every((t) => t.drawn === null)).toBe(true);
  });
  it('a joker in the unseen tiles always helps, and the flipped one is not among them', () => {
    const a = is(ask(q(ready, { flipped: parseKinds('1p')[0]! }), PINOY_STANDARD), 'waiting');
    expect(a.tiles.find((t) => t.kind === parseKinds('1p')[0])?.left).toBe(3);
  });
  it('the odds are those of drawing without putting back', () => {
    expect(chance(4, 100, 1)).toBeCloseTo(0.04, 12);
    expect(chance(4, 100, 2)).toBeCloseTo(1 - (96 * 95) / (100 * 99), 12);
    expect(chance(0, 50, 5)).toBe(0);
    expect(chance(3, 3, 2)).toBe(1);
  });
});

describe('the rest', () => {
  const r = CLASSIC_NO_JOKER;
  it('sees a complete hand, a winning discard, and what only the left neighbor’s tile allows', () => {
    expect(is(ask(q('1m 2m 3m 4m 5m 6m 7m 8m 9m 2p 3p 4p 6s 7s 8s 9p 9p'), r), 'won').worth).toBeGreaterThan(0);
    const wait = '1m 2m 3m 4m 5m 6m 7m 8m 9m 2p 3p 4p 6s 7s 9p 9p';
    expect(is(ask(q(wait, { thrown: { kind: parseKinds('5s')[0]!, left: false } }), r), 'claim').choice).toBe('win');
    const near = '1m 2m 3m 4m 5m 6m 7m 8m 9m 2p 3p 6s 7s 9p 9p 1s', eight = { kind: parseKinds('8s')[0]!, left: true };
    const a = is(ask(q(near, { thrown: eight }), r), 'claim');
    expect([a.choice, a.with, a.now, a.after]).toEqual(['chow', parseKinds('6s 7s'), 1, 0]);
    expect(is(ask(q(near, { thrown: { ...eight, left: false } }), r), 'claim').choice).toBe('pass');
  });
  it('says what is missing and never lets a fifth copy in', () => {
    expect(is(ask(EMPTY_QUESTION, PINOY_STANDARD), 'unfinished').say).toMatch(/flipped/);
    expect(is(ask(q('1m 2m'), r), 'unfinished').say).toMatch(/14 more tiles/);
    const four = q('1m 1m 1m', { seen: parseKinds('1m') }), one = parseKinds('1m')[0]!;
    for (const to of ['hand', 'seen', 'thrown'] as const) expect(canPut(four, r, to, one)).toBe(false);
    expect(canLay(four, r, { type: 'chow', kind: one })).toBe(false);
    expect(canLay(EMPTY_QUESTION, r, { type: 'chow', kind: parseKinds('8m')[0]! })).toBe(false);
    expect(canLay(EMPTY_QUESTION, r, { type: 'chow', kind: parseKinds('7m')[0]! })).toBe(true);
  });
  it('the screen shows each kind of answer', () => {
    const html = (start: Question) => renderToStaticMarkup(createElement(AskScreen, { customPresets: [], onBack: () => undefined, start }));
    const joker = { flipped: parseKinds('1p')[0]! };
    expect(html(EMPTY_QUESTION)).toContain('Choose the tile that was flipped');
    expect(html(q('1m 2m 3m 4m 5m 6m 7m 8m 9m 2p 3p 4p 6s 7s 9p 9p', joker))).toContain('You are ready.');
    expect(html(q('1m 2m 3m 4m 5m 6m 7m 8m 9m 2p 3p 4p 6s 7s 9p 9p 1s', joker))).toContain('Throw it and see what I wait for');
    for (const s of [q('1m 2m 3m 4m 5m 6m 7m 8m 9m 2p 3p 6s 7s 9p 9p 1s', { ...joker, seen: parseKinds('8s'), thrown: { kind: parseKinds('8s')[0]!, left: true } }), q('1m 2m 3m 4m 5m 6m 7m 8m 9m 2p 3p 4p 6s 7s 8s 9p 9p', joker)]) expect(html(s)).not.toMatch(/NaN|undefined/);
  });
  it('works with Visayan tiles and sets', () => {
    const rules = VISAYAN, a = ask({ ...EMPTY_QUESTION, flipped: rules.joker.enabled ? 0 : null, open: [{ type: 'beauty', kind: 31 }], hand: parseKinds('1p 2p 3p 4p 5p 6p 7p 8p 9p 2s 3s 9m 9m') }, rules);
    expect(is(a, 'waiting').away).toBe(0);
  });
});
