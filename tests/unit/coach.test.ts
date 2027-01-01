import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { aiAction, decide } from '../../src/ai';
import { weighDiscards } from '../../src/ai/policy';
import { DAILY_SIZE, DRILL_RULES, type Drill, dailyDrills, gradeDrill } from '../../src/coach/drills';
import { type Mistake, type Progress, addDays, addHand, answerDaily, answerMistake, currentStreak, dueMistakes, emptyProgress, insights, loadProgress, parseProgress, saveProgress } from '../../src/coach/progress';
import { replayHand } from '../../src/coach/replay';
import { type Review, discardsOf, judge, keyPoints, reviewHand } from '../../src/coach/review';
import { legalActions, seatsToAct } from '../../src/engine/hand';
import { type MatchState, applyMatchAction, createMatch } from '../../src/engine/match';
import { createRng } from '../../src/engine/rng';
import { viewFor } from '../../src/engine/view';
import { memoryStore } from '../../src/persistence/storage';
import { CLASSIC_NO_JOKER, PINOY_STANDARD } from '../../src/rules/presets';
import { buildTileSet } from '../../src/rules/tileset';
import { kindName } from '../../src/ui/format';
import { PracticeScreen, Problem } from '../../src/ui/practice/PracticeScreen';
import { ReviewModal } from '../../src/ui/practice/ReviewModal';
import { HABIT, claimWhy, discardWhy, summaryText } from '../../src/ui/practice/words';
import { buildHand, tileIn } from '../helpers/handBuilder';

type Level = 'easy' | 'medium' | 'hard';
/** Computer players play `hands` hands; seat 0 plays at `me`. */
function played(seed: string, hands: number, me: Level, rules = PINOY_STANDARD): MatchState {
  let m = createMatch(rules, seed);
  const rng = createRng(seed);
  while (m.history.length < hands) {
    if (m.phase === 'matchOver') break;
    if (m.phase === 'handOver') { m = applyMatchAction(m, { type: 'nextHand' }).match; continue; }
    const seat = seatsToAct(m.hand, m.rules)[0]!;
    m = applyMatchAction(m, aiAction(m.hand, m.rules, seat, seat === 0 ? me : 'medium', rng)).match;
  }
  return m;
}

describe('playing a hand again', () => {
  const m = played('coach-replay', 4, 'easy');
  it('shows every move of the hand asked for, in order, and nothing else', () => {
    const seen = m.history.map((_, i) => {
      const moves: string[] = [];
      expect(replayHand(m, i, (before, a) => { expect(before.history.length).toBe(i); moves.push(JSON.stringify(a)); })).toBe(true);
      return moves;
    });
    expect(seen.flat()).toEqual(m.actionLog.filter((a) => a.type !== 'nextHand').map((a) => JSON.stringify(a)));
  });
  it('says no to a hand that is not there, and to a log that does not fit', () => {
    expect(replayHand(m, 99, () => {})).toBe(false);
    expect(replayHand({ ...m, seed: 'other' }, 0, () => {})).toBe(false);
    expect(reviewHand({ ...m, actionLog: [] }, 0)).toBeNull();
  });
});

describe('the review', () => {
  it('agrees with the hard player about every choice, and never with more than it could see', () => {
    for (const seed of ['coach-a', 'coach-b', 'coach-c']) {
      const m = played(seed, 3, 'hard');
      m.history.forEach((_, i) => {
        const r = reviewHand(m, i)!;
        expect(r.points).toEqual([]);
        expect(r.agreed).toBe(r.decisions);
      });
    }
  });
  it('finds what a beginner gives away, and leaves the match alone', () => {
    let decisions = 0, points = 0;
    for (const seed of ['coach-d', 'coach-e', 'coach-f']) {
      const m = played(seed, 4, 'easy'), before = JSON.stringify(m);
      m.history.forEach((_, i) => { const r = reviewHand(m, i)!; decisions += r.decisions; points += r.points.length; expect(r.agreed + r.close + r.points.filter((p) => p.kind !== 'missedWin').length).toBe(r.decisions); });
      expect(JSON.stringify(m)).toBe(before);
    }
    expect(points).toBeGreaterThan(decisions * 0.1);
  });
  it('notices a win that was passed', () => {
    let m = createMatch(PINOY_STANDARD, 'coach-pass');
    const rng = createRng('x');
    let passed = false;
    for (let k = 0; k < 40 && !passed; k++) {
      m = createMatch(PINOY_STANDARD, `coach-pass-${k}`);
      while (m.phase === 'playing') {
        const seat = seatsToAct(m.hand, m.rules)[0]!, legal = legalActions(m.hand, m.rules, seat);
        const skip = seat === 0 && legal.some((a) => a.type === 'claimWin');
        if (skip) passed = true;
        m = applyMatchAction(m, skip ? { type: 'pass', seat } : decide(viewFor(m.hand, seat), legal, m.rules, 'medium', rng).action).match;
      }
    }
    expect(passed).toBe(true);
    expect(reviewHand(m, 0)!.points.some((p) => p.kind === 'missedWin' && !p.selfDraw)).toBe(true);
  });
  it('gives the reason a discard was worse', () => {
    const R = CLASSIC_NO_JOKER, s = buildHand({ rules: R, hands: ['123m 456m 789m 123p 45p 77s 9s', '', '', ''] });
    const view = viewFor(s, 0), t = (k: string) => tileIn(s, R, 0, k);
    expect(judge(view, R, t('9s'))).toMatchObject({ verdict: 'best', gap: 0 });
    const bad = judge(view, R, t('4p'))!;
    expect(bad).toMatchObject({ verdict: 'miss', better: t('9s'), reason: 'slower', coach: { away: 0 }, mine: { away: 1 } });
    expect(discardWhy(bad, (x) => kindName(buildTileSet(R).kindOf[x]!))).toMatch(/leaves you ready to win\..*1 step from ready/);
  });
  it('the key points are the costliest, in the order they happened', () => {
    const p = (turn: number, gap: number) => ({ kind: 'missedWin' as const, turn, selfDraw: true, gap });
    expect(keyPoints({ decisions: 0, agreed: 0, close: 0, dealtIn: false, points: [p(1, 5), p(2, 50), p(3, 20)] }, 2).map((x) => x.turn)).toEqual([2, 3]);
  });
});

let today: Drill[] = [];
beforeAll(() => void (today = dailyDrills('2027-01-02')));
describe('the daily problems', () => {
  it('are the same for everyone on a date, easiest first, each with one clear answer', () => {
    expect(today.length).toBe(DAILY_SIZE);
    expect(today.map((d) => d.level)).toEqual(['easy', 'easy', 'medium', 'medium', 'hard']);
    expect(dailyDrills('2027-01-02')).toEqual(today);
    expect(dailyDrills('2027-01-03')).not.toEqual(today);
    for (const d of today) {
      const { rows } = weighDiscards(d.view, discardsOf(d.view, DRILL_RULES), DRILL_RULES);
      expect(gradeDrill(rows)).toBe(d.level);
      expect(rows.map((r) => r.action.tile).filter((t) => judge(d.view, DRILL_RULES, t)!.verdict === 'best')).toHaveLength(1);
    }
  });
});

describe('the practice record', () => {
  const day = '2027-01-02';
  const m = played('coach-rec', 4, 'easy');
  const reviews = m.history.map((_, i) => reviewHand(m, i)!);
  const withMistakes = (): Progress => reviews.reduce((p, review, i) => addHand(p, { key: `k${i}`, review, rules: m.rules, day }), emptyProgress());

  it('counts a hand once and keeps its costliest discards to play again', () => {
    const p = withMistakes();
    expect(addHand(p, { key: 'k3', review: reviews[3]!, rules: m.rules, day })).toBe(p);
    expect(p.recent.length).toBe(4);
    expect(p.mistakes.length).toBeGreaterThan(0);
    expect(dueMistakes(p, day)).toHaveLength(p.mistakes.length);
  });
  it('a right answer sends a mistake away for longer each time; a wrong one brings it back tomorrow', () => {
    let p = withMistakes();
    const id = p.mistakes[0]!.id, due = () => p.mistakes.find((x) => x.id === id)?.due;
    p = answerMistake(p, id, true, day); expect(due()).toBe(addDays(day, 1));
    p = answerMistake(p, id, true, day); expect(due()).toBe(addDays(day, 3));
    p = answerMistake(p, id, false, day); expect(due()).toBe(addDays(day, 1));
    for (let k = 0; k < 4; k++) p = answerMistake(p, id, true, day);
    expect(due()).toBeUndefined();
  });
  it('the streak grows with each finished day and survives until the day is over', () => {
    const finish = (p: Progress, d: string) => [1, 2, 3, 4, 5].reduce((q, x) => answerDaily(q, x % 2 === 0, d), p);
    let p = finish(finish(emptyProgress(), '2027-01-01'), '2027-01-02');
    expect([currentStreak(p, '2027-01-02'), currentStreak(p, '2027-01-03'), currentStreak(p, '2027-01-04')]).toEqual([2, 2, 0]);
    expect(answerDaily(p, true, '2027-01-02')).toBe(p);
    p = finish(p, '2027-01-09');
    expect([p.daily.streak, p.daily.best]).toEqual([1, 2]);
  });
  it('compares the last ten hands with the ten before, and names a habit only after enough of them', () => {
    const p = { ...emptyProgress(), recent: [...Array(10).fill([10, 5]), ...Array(10).fill([10, 8])] as [number, number][], habits: { slower: 5, claimedTooSoon: 2 } };
    expect(insights(p)).toMatchObject({ agreement: 0.8, habit: null });
    expect(insights(p).change).toBeCloseTo(0.3, 9);
    expect(insights({ ...p, habits: { slower: 5, claimedTooSoon: 6 } }).habit).toBe('claimedTooSoon');
  });
  it('saves and loads, and drops anything damaged', () => {
    const p = withMistakes(), store = memoryStore();
    saveProgress(store, p);
    expect(loadProgress(store)).toEqual(p);
    expect(parseProgress('garbage')).toEqual(emptyProgress());
    const bad = structuredClone(p) as unknown as { mistakes: Mistake[]; recent: unknown[]; daily: unknown };
    const ok = bad.mistakes.length;
    bad.mistakes.push({ ...bad.mistakes[0]!, tile: 9999 }, { ...bad.mistakes[0]!, view: { ...bad.mistakes[0]!.view, players: [] } }, null as unknown as Mistake);
    bad.recent.push([0, 5], 'x');
    bad.daily = { day: 'never', answers: [1], streak: -4 };
    const q = parseProgress(JSON.stringify(bad));
    expect(q.mistakes).toHaveLength(ok);
    expect(q.recent).toHaveLength(4);
    expect(q.daily).toEqual(emptyProgress().daily);
  });
});

describe('on the screen', () => {
  const noop = () => {};
  const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => {
    const out = renderToStaticMarkup(el);
    expect(out).not.toMatch(/undefined|NaN|\[object/);
    return out;
  };
  it('the review names tiles and reasons for every kind of point', () => {
    const points = new Set<string>();
    for (const seed of ['coach-s1', 'coach-s2', 'coach-s3', 'coach-s4']) {
      const m = played(seed, 4, 'easy');
      m.history.forEach((_, i) => {
        const review = reviewHand(m, i)!;
        review.points.forEach((p) => points.add(p.kind));
        const out = html(createElement(ReviewModal, { review, match: m, onClose: noop, onPractice: noop }));
        expect(out).toContain('Hand review');
        expect(out).toContain('sees only what you could see');
      });
    }
    expect([...points].sort()).toEqual(expect.arrayContaining(['claim', 'discard']));
  });
  it('the words fit each case', () => {
    const r = (p: Partial<Review>): Review => ({ decisions: 0, agreed: 0, close: 0, points: [], dealtIn: false, ...p });
    expect(summaryText(r({}))).toContain('no choices');
    expect(summaryText(r({ decisions: 9, agreed: 6, close: 1 }))).toBe('You and the coach agreed on 6 of 9 choices, and 1 more was close.');
    const c = { kind: 'claim' as const, turn: 2, tile: 5, gap: 20 };
    expect(claimWhy({ ...c, did: 'pass', coach: 'pung', away: { now: 2, did: 2, coach: 1 } }, () => '5 Dots')).toBe('The coach would take the pung on 5 Dots: you were 2 steps from ready, and it would leave you 1 step from ready.');
    expect(claimWhy({ ...c, did: 'chow', coach: 'pass', away: { now: 2, did: 2, coach: 2 } }, () => '5 Dots')).toContain('no closer than before');
    expect(Object.values(HABIT).every((x) => x.length > 40)).toBe(true);
  });
  it('practice shows today’s problems, and a problem shows the table and the hand', () => {
    const out = html(createElement(PracticeScreen, { progress: emptyProgress(), onChange: noop, onBack: noop }));
    for (const x of ['Today’s problems', 'Your mistakes', 'Your play', 'Start']) expect(out).toContain(x);
    for (const d of today) {
      const p = html(createElement(Problem, { title: 'Problem 1 of 5', note: 'Hard', view: d.view, rules: DRILL_RULES, last: false, onAnswer: noop, onNext: noop, onStop: noop }));
      expect(p).toContain('Which tile would you throw?');
      expect(p.match(/<button[^>]*class="tile/g)).toHaveLength(d.view.myHand.concealed.length);
    }
  });
});
