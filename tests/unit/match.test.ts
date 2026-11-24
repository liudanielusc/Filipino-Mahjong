import { describe, expect, it } from 'vitest';
import { applyMatchAction, createMatch, replayMatch } from '../../src/engine/match';
import { createRng } from '../../src/engine/rng';
import { viewFor } from '../../src/engine/view';
import { PINOY_STANDARD } from '../../src/rules/presets';
import { SaveError, deserializeMatch, serializeMatch } from '../../src/persistence/save';
import { heuristicChoice, playHand, playMatch } from '../helpers/bots';
import { checkMatchInvariants } from '../helpers/invariants';
import { seatsToAct } from '../../src/engine/hand';
import { customizeRules } from '../../src/rules/merge';

describe('match lifecycle', () => {
  it('is deterministic for a seed', () => {
    expect(createMatch(PINOY_STANDARD, 'm1')).toEqual(createMatch(PINOY_STANDARD, 'm1'));
    expect(createMatch(PINOY_STANDARD, 'm1').hand.wall.tiles).not.toEqual(createMatch(PINOY_STANDARD, 'm2').hand.wall.tiles);
  });

  it('plays a full East-only match to the end with every invariant holding', () => {
    const m = playMatch(createMatch(PINOY_STANDARD, 'full-1'), createRng('bots-1'), checkMatchInvariants);
    expect(m.phase).toBe('matchOver');
    expect(m.progress.rotation).toBe(4);
    expect(m.history.length).toBe(m.progress.handsPlayed);
    expect(m.balances.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('nextHand is refused mid-hand and hand actions are refused between hands', () => {
    const m = createMatch(PINOY_STANDARD, 'phase');
    expect(() => applyMatchAction(m, { type: 'nextHand' })).toThrow(/between hands/);
    const over = playHand(m, createRng('b'));
    expect(over.phase).toBe('handOver');
    expect(() => applyMatchAction(over, { type: 'pass', seat: 0 })).toThrow(/No hand in progress/);
  });
});

describe('settlement in the match', () => {
  it('pays wins into the balances and records the scoring', () => {
    let m = createMatch(PINOY_STANDARD, 'settle');
    const rng = createRng('bots-settle');
    let summary;
    for (let i = 0; i < 20 && !summary; i++) {
      m = playHand(m, rng, checkMatchInvariants);
      const last = m.history.at(-1)!;
      if (last.result.kind === 'win') summary = last;
      else m = applyMatchAction(m, { type: 'nextHand' }).match;
    }
    expect(summary).toBeDefined();
    const sc = summary!.scores[0]!;
    const received = summary!.payments.filter((p) => p.reason === 'win' && p.to === sc.seat).reduce((n, p) => n + p.amount, 0);
    expect(received).toBeGreaterThanOrEqual(sc.handValue * 4); // at least H + H + 2H
    expect(m.balances.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('pays the jai alai pot when a player reaches the target', () => {
    const rules = customizeRules(PINOY_STANDARD, { jaiAlai: { sidePot: true, target: 1, potValue: 4 }, match: { length: 'hands', hands: 50 } });
    let m = createMatch(rules, 'pot');
    const rng = createRng('bots-pot');
    while (m.history.at(-1)?.result.kind !== 'win') {
      if (m.phase === 'handOver') m = applyMatchAction(m, { type: 'nextHand' }).match;
      m = playHand(m, rng);
    }
    const before = [...m.balances];
    m = applyMatchAction(m, { type: 'nextHand' }).match;
    const pot = m.history.at(-1)!.payments.filter((p) => p.reason === 'jaiAlai');
    expect(pot).toHaveLength(3);
    const winner = pot[0]!.to;
    expect(m.balances[winner]! - before[winner]!).toBe(12 + m.hand.ledger.filter((p) => p.to === winner).reduce((n, p) => n + p.amount, 0) - m.hand.ledger.filter((p) => p.from === winner).reduce((n, p) => n + p.amount, 0));
    expect(m.progress.jaiAlai.potsWon[winner]).toBe(1);
  });
});

describe('replay and save/resume', () => {
  it('replaying the action log from the seed rebuilds the same match', () => {
    const live = playMatch(createMatch(PINOY_STANDARD, 'replay'), createRng('bots-r'));
    expect(replayMatch(PINOY_STANDARD, 'replay', live.actionLog)).toEqual(live);
  });

  it('a mid-hand snapshot restores exactly and continues identically', () => {
    let m = createMatch(PINOY_STANDARD, 'save');
    const rng = createRng('bots-s');
    for (let i = 0; i < 12; i++) {
      const seat = seatsToAct(m.hand, m.rules)[0]!;
      m = applyMatchAction(m, heuristicChoice(m.hand, m.rules, seat, rng)).match;
    }
    expect(m.phase).toBe('playing');
    const restored = deserializeMatch(serializeMatch(m));
    expect(restored).toEqual(m);
    const seat = seatsToAct(m.hand, m.rules)[0]!;
    const action = heuristicChoice(m.hand, m.rules, seat, createRng('next'));
    expect(applyMatchAction(restored, action).match).toEqual(applyMatchAction(m, action).match);
  });

  it('rejects files that are not saves, or from a newer app', () => {
    expect(() => deserializeMatch('nope')).toThrow(SaveError);
    expect(() => deserializeMatch('{"format":"other","version":1}')).toThrow(/not a Pinoy Mahjong save/);
    const json = JSON.parse(serializeMatch(createMatch(PINOY_STANDARD, 'v')));
    json.version = 99;
    expect(() => deserializeMatch(JSON.stringify(json))).toThrow(/newer version/);
  });
});

describe('player view', () => {
  it('hides other hands, the wall order and secret kang faces', () => {
    const m = createMatch(PINOY_STANDARD, 'view');
    const v = viewFor(m.hand, 2);
    expect(v.myHand.concealed).toEqual(m.hand.players[2]!.concealed);
    expect(v.players[0]!.concealedCount).toBe(m.hand.players[0]!.concealed.length);
    expect(JSON.stringify(v)).not.toContain('"wall"');
    expect(Object.keys(v.players[0]!)).not.toContain('concealed');
    const withSecret = structuredClone(m.hand);
    withSecret.players[1]!.melds.push({ type: 'secret', tiles: [1, 2, 3, 4] });
    expect(viewFor(withSecret, 2).players[1]!.melds[0]!.tiles).toEqual([]);
    expect(viewFor(withSecret, 1).players[1]!.melds[0]!.tiles).toEqual([1, 2, 3, 4]);
  });
});
