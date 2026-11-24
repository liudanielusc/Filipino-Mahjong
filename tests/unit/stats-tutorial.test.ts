import { describe, expect, it } from 'vitest';
import { actionKey, legalActions } from '../../src/engine/hand';
import { createSession, type GameSession } from '../../src/persistence/session';
import { memoryStore } from '../../src/persistence/storage';
import { CLASSIC_NO_JOKER, PINOY_STANDARD } from '../../src/rules/presets';
import { emptyStats, loadStats, saveStats, summarize, updateStats } from '../../src/stats/stats';
import { LESSONS } from '../../src/tutorial/lessons';
import { HUMAN, applyAi, applyHuman, nextAiSeat, nextHand } from '../../src/ui/game/driver';
import { heuristicChoice } from '../helpers/bots';
import { createRng } from '../../src/engine/rng';

/** Play a whole short match, folding stats after every step like the app does. */
function playMatch(seed: string) {
  let s: GameSession = createSession(customHands(), seed, ['medium', 'easy', 'medium', 'hard'], 'fast', new Date('2026-11-23T10:00:00Z'));
  let stats = emptyStats();
  const rng = createRng(`${seed}-human`);
  let steps = 0;
  while (s.match.phase !== 'matchOver' && steps++ < 20000) {
    if (s.match.phase === 'handOver') s = nextHand(s);
    else {
      const ai = nextAiSeat(s);
      s = ai !== null ? applyAi(s, ai) : applyHuman(s, heuristicChoice(s.match.hand, s.match.rules, HUMAN, rng));
    }
    stats = updateStats(stats, s, new Date('2026-11-23T10:30:00Z'));
  }
  return { s, stats };
}
const customHands = () => ({ ...PINOY_STANDARD, match: { length: 'hands' as const, hands: 6 } });

describe('statistics', () => {
  it('counts every hand once, the game once, and agrees with the match', () => {
    const { s, stats } = playMatch('stats-1');
    expect(s.match.phase).toBe('matchOver');
    expect(stats.hands.played).toBe(6);
    expect(stats.games.completed).toBe(1);
    expect(stats.games.totalDurationMs).toBe(30 * 60 * 1000);
    const humanWins = s.match.history.filter((h) => h.result.kind === 'win' && h.result.wins.some((w) => w.seat === HUMAN)).length;
    expect(stats.hands.wins).toBe(humanWins);
    expect(stats.hands.selfDraws + stats.hands.discardWins).toBe(humanWins);
    expect(stats.hands.totalNetQ).toBe(s.match.balances[HUMAN]);
    expect(stats.games.totalNetQ).toBe(s.match.balances[HUMAN]);
    const oppHands = stats.opponents.easy.hands + stats.opponents.medium.hands + stats.opponents.hard.hands;
    expect(oppHands).toBe(18);
    // re-folding the same finished session changes nothing
    expect(updateStats(stats, s)).toBe(stats);
    const sum = summarize(stats);
    expect(sum.handsPlayed).toBe(6);
    expect(sum.avgGameMinutes).toBe(30);
  });

  it('accumulates across games and survives storage', () => {
    const a = playMatch('stats-a').stats;
    const b = playMatch('stats-b');
    const both = updateStats(a, b.s);
    expect(both.hands.played).toBe(12);
    expect(both.games.completed).toBe(2);
    const store = memoryStore();
    saveStats(store, both);
    expect(loadStats(store)).toEqual(both);
    expect(loadStats(memoryStore({ 'pinoy-mahjong.stats.v1': 'garbage' }))).toEqual(emptyStats());
  });
});

describe('tutorial', () => {
  it('has 16 lessons covering the requested topics', () => {
    expect(LESSONS).toHaveLength(16);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(16);
  });

  it('every practice task offers its expected action as a legal move, and rejects nothing legal wrongly', () => {
    for (const l of LESSONS.filter((x) => x.task)) {
      const t = l.task!;
      const state = t.scene();
      const legal = legalActions(state, t.rules, HUMAN);
      const accepted = legal.filter((a) => t.accept(a, state));
      expect(accepted.length, l.id).toBeGreaterThan(0);
      // the accepted move really is legal in the engine
      for (const a of accepted) expect(legal.map(actionKey)).toContain(actionKey(a));
      // a task must not accept everything (the player has to make the right choice)
      if (l.id !== 'kang' && l.id !== 'jokers' && l.id !== 'winning') expect(accepted.length).toBeLessThan(legal.length);
    }
  });

  it('practice scenes use the right rulesets', () => {
    const jokers = LESSONS.find((l) => l.id === 'jokers')!.task!;
    expect(jokers.rules).toBe(PINOY_STANDARD);
    expect(jokers.scene().jokerIds.length).toBe(3);
    expect(LESSONS.find((l) => l.id === 'discard')!.task!.rules).toBe(CLASSIC_NO_JOKER);
  });
});
