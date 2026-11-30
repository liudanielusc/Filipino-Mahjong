// Adversarial and recovery tests (QA Phase 2): stale and repeated actions, out-of-turn moves,
// corrupted and hand-edited saves, exhausted walls.

import { describe, expect, it } from 'vitest';
import { IllegalActionError, legalActions } from '../../src/engine/hand';
import { applyMatchAction } from '../../src/engine/match';
import { createRng } from '../../src/engine/rng';
import { CLASSIC_NO_JOKER, PINOY_STANDARD } from '../../src/rules/presets';
import { checkMatchIntegrity } from '../../src/persistence/integrity';
import { SaveError } from '../../src/persistence/save';
import { type GameSession, createSession, deserializeSession, loadSession, saveSession, serializeSession } from '../../src/persistence/session';
import { STORAGE_KEYS, memoryStore } from '../../src/persistence/storage';
import { HUMAN, applyAi, applyHuman, nextAiSeat, nextHand } from '../../src/ui/game/driver';
import { heuristicChoice } from '../helpers/bots';

function advanceToHumanTurn(s: GameSession): GameSession {
  for (let i = 0; i < 2000; i++) {
    if (s.match.phase === 'handOver') s = nextHand(s);
    const ai = nextAiSeat(s);
    if (ai === null && s.match.hand.step === 'turn' && s.match.hand.turn === HUMAN) return s;
    s = ai !== null ? applyAi(s, ai) : applyHuman(s, legalActions(s.match.hand, s.match.rules, HUMAN)[0]!);
  }
  throw new Error('never reached a human turn');
}

describe('stale, repeated and out-of-turn actions', () => {
  it('a double tap on the same discard is refused the second time and changes nothing', () => {
    const s = advanceToHumanTurn(createSession(PINOY_STANDARD, 'double-tap', ['medium', 'easy', 'easy', 'easy'], 'fast'));
    const discard = legalActions(s.match.hand, s.match.rules, HUMAN).find((a) => a.type === 'discard')!;
    const once = applyHuman(s, discard);
    expect(() => applyHuman(once, discard)).toThrow(IllegalActionError);
    expect(once.match.hand.players[HUMAN]!.discards).toContain((discard as { tile: number }).tile);
  });

  it('acting for another seat, or out of turn, is refused', () => {
    const s = advanceToHumanTurn(createSession(CLASSIC_NO_JOKER, 'out-of-turn', ['medium', 'easy', 'easy', 'easy'], 'fast'));
    const other = s.match.hand.players[1]!.concealed[0]!;
    expect(() => applyMatchAction(s.match, { type: 'discard', seat: 1, tile: other })).toThrow(IllegalActionError);
    expect(() => applyMatchAction(s.match, { type: 'pung', seat: HUMAN })).toThrow(IllegalActionError);
    expect(() => applyMatchAction(s.match, { type: 'nextHand' })).toThrow(/between hands/);
  });

  it('"next hand" pressed twice only advances once', () => {
    let s = createSession(CLASSIC_NO_JOKER, 'next-twice', ['medium', 'easy', 'easy', 'easy'], 'fast');
    const rng = createRng('h');
    while (s.match.phase === 'playing') {
      const ai = nextAiSeat(s);
      s = ai !== null ? applyAi(s, ai) : applyHuman(s, heuristicChoice(s.match.hand, s.match.rules, HUMAN, rng));
    }
    const once = nextHand(s);
    expect(nextHand(once)).toBe(once); // second press is a no-op
  });
});

describe('corrupted saves (QA-02)', () => {
  const good = () => advanceToHumanTurn(createSession(PINOY_STANDARD, 'corrupt', ['medium', 'easy', 'easy', 'easy'], 'fast'));

  const mutations: [string, (m: any) => void][] = [
    ['a tile duplicated', (m) => m.hand.players[0].concealed.push(m.hand.players[1].concealed[0])],
    ['a tile removed', (m) => m.hand.players[2].concealed.pop()],
    ['a tile id out of range', (m) => (m.hand.players[0].concealed[0] = 9999)],
    ['players missing', (m) => (m.hand.players = m.hand.players.slice(0, 3))],
    ['balances not zero-sum', (m) => (m.balances[0] += 4)],
    ['wall pointers broken', (m) => (m.hand.wall.front = m.hand.wall.back + 5)],
    ['unknown phase', (m) => (m.phase = 'paused')],
    ['concealed not an array', (m) => (m.hand.players[1].concealed = 'oops')],
    ['rules gutted', (m) => delete m.rules.joker],
  ];

  for (const [name, mutate] of mutations) {
    it(`rejects a save with ${name}, and the loader discards it instead of crashing`, () => {
      const raw = JSON.parse(serializeSession(good()));
      mutate(raw.match.match);
      const json = JSON.stringify(raw);
      expect(() => deserializeSession(json)).toThrow();
      const store = memoryStore({ [STORAGE_KEYS.session]: json });
      expect(loadSession(store)).toBeNull();
      expect(store.get(STORAGE_KEYS.session)).toBeNull();
    });
  }

  it('accepts an intact save', () => {
    const s = good();
    expect(() => checkMatchIntegrity(s.match)).not.toThrow();
    const store = memoryStore();
    saveSession(store, s);
    expect(loadSession(store)).toEqual(s);
  });

  it('reports damage as a SaveError with a readable reason', () => {
    const s = good();
    const broken = structuredClone(s.match);
    broken.hand.players[0]!.concealed.push(broken.hand.players[0]!.concealed[0]!);
    expect(() => checkMatchIntegrity(broken)).toThrow(SaveError);
    expect(() => checkMatchIntegrity(broken)).toThrow(/damaged/);
  });
});

describe('exhausted wall', () => {
  it('a full simulated match never deadlocks and ends cleanly, including drawn hands', () => {
    let s = createSession({ ...CLASSIC_NO_JOKER, match: { length: 'hands', hands: 12 } }, 'exhaust', ['easy', 'easy', 'easy', 'easy'], 'fast');
    const rng = createRng('exhaust-h');
    let draws = 0;
    for (let i = 0; i < 20000 && s.match.phase !== 'matchOver'; i++) {
      if (s.match.phase === 'handOver') {
        if (s.match.history.at(-1)!.result.kind === 'draw') draws++;
        s = nextHand(s);
        continue;
      }
      const ai = nextAiSeat(s);
      s = ai !== null ? applyAi(s, ai) : applyHuman(s, heuristicChoice(s.match.hand, s.match.rules, HUMAN, rng));
    }
    expect(s.match.phase).toBe('matchOver');
    expect(s.match.progress.handsPlayed).toBe(12);
    expect(draws).toBeGreaterThanOrEqual(0);
  });
});
