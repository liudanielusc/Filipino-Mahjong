// Practice: today's problems, your own mistakes to play again, and how your play is changing.

import { useCallback, useEffect, useRef, useState } from 'react';
import { DAILY_SIZE, DRILL_RULES, type Drill, findDrills } from '../../coach/drills';
import { type Mistake, type Progress, answerDaily, answerMistake, currentStreak, dayKey, dueMistakes, insights, todaysAnswers } from '../../coach/progress';
import { type DiscardJudgment, discardsOf, judge } from '../../coach/review';
import type { PlayerView } from '../../engine/view';
import type { CustomPreset } from '../../persistence/presets';
import type { RulesConfig } from '../../rules/schema';
import type { TileId } from '../../rules/tileset';
import { Tile } from '../tiles/Tile';
import { AskScreen } from './AskScreen';
import { SeenTable, tilesOf } from './Position';
import { HABIT, discardWhy } from './words';

const LEVEL = { easy: 'Warm-up', medium: 'Medium', hard: 'Hard' } as const;
const plural = (x: number, one: string) => `${x} ${one}${x === 1 ? '' : 's'}`;

/** One problem: pick a tile, throw it, read the coach's answer. */
export function Problem({ title, note, view, rules, last, onAnswer, onNext, onStop }: {
  title: string; note: string; view: PlayerView; rules: RulesConfig; last: boolean; onAnswer: (right: boolean) => void; onNext: () => void; onStop: () => void;
}) {
  const [picked, setPicked] = useState<TileId | null>(null);
  const [answer, setAnswer] = useState<DiscardJudgment | null>(null);
  const { hand, kind, isJoker, name } = tilesOf(view, rules);
  const allowed = new Set(discardsOf(view, rules).map((a) => a.tile));
  const own = view.myHand.melds;
  const play = (t: TileId) => {
    const j = judge(view, rules, t);
    setAnswer(j);
    onAnswer(j !== null && j.verdict !== 'miss');
  };
  const tap = (t: TileId) => (!allowed.has(t) ? undefined : picked === t ? play(t) : setPicked(t));
  return (
    <div className="screen coach">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onStop}>{answer && last ? 'Done' : 'Stop'}</button>
        <h1>{title}</h1>
        <span className="coach__note">{note}</span>
      </header>
      <SeenTable view={view} rules={rules} />
      {own.length > 0 && <div className="seen__tiles coach__own">{own.map((m, i) => <span key={i} className="seen__meld">{m.tiles.map((t) => <Tile key={t} size="meld" kind={kind(t)} joker={isJoker(t)} />)}</span>)}</div>}
      <div className="coach__rack" role="group" aria-label="Your hand">
        {hand.map((t) => (answer
          ? <Tile key={t} kind={kind(t)} joker={isJoker(t)} highlight={t === answer.better} selected={t === answer.tile} />
          : <Tile key={t} kind={kind(t)} joker={isJoker(t)} selected={picked === t} dim={!allowed.has(t)} onClick={() => tap(t)} />))}
      </div>
      {answer ? (
        <div className={`coach__answer${answer.verdict === 'miss' ? '' : ' coach__answer--ok'}`} role="status">
          <strong>{answer.verdict === 'best' ? 'That is the coach’s choice.' : answer.verdict === 'close' ? 'Good: as strong as the coach’s choice, or nearly.' : `The coach would throw ${name(answer.better)}.`}</strong>
          {answer.verdict === 'miss' && <span> {discardWhy(answer, name)}</span>}
        </div>
      ) : (
        <p className="coach__ask">{picked === null ? 'Which tile would you throw?' : `Throw ${name(picked)}? Tap it again, or press Discard.`}</p>
      )}
      <div className="coach__actions">
        {answer ? !last && <button className="btn btn--primary" autoFocus onClick={onNext}>Next</button> : <button className="btn btn--primary" disabled={picked === null} onClick={() => picked !== null && play(picked)}>Discard</button>}
      </div>
    </div>
  );
}

type Mode = { kind: 'home' } | { kind: 'ask' } | { kind: 'daily'; at: number } | { kind: 'mistakes'; list: Mistake[]; at: number };

export function PracticeScreen({ progress, onChange, onBack, customPresets = [], today = dayKey }: { progress: Progress; customPresets?: CustomPreset[]; onChange: (p: Progress) => void; onBack: () => void; today?: () => string }) {
  const [mode, setMode] = useState<Mode>({ kind: 'home' });
  const [drills, setDrills] = useState<{ day: string; list: Drill[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  const day = today();

  const startDaily = useCallback(() => {
    const at = todaysAnswers(progress, day).length;
    if (drills?.day === day) return setMode({ kind: 'daily', at });
    setBusy(true);
    const search = findDrills(day);
    const step = () => {
      if (!alive.current) return;
      const r = search.next(); // one hand at a time, so the screen keeps drawing
      if (!r.done) return void window.setTimeout(step, 0);
      setDrills({ day, list: r.value });
      setBusy(false);
      setMode({ kind: 'daily', at });
    };
    window.setTimeout(step, 30);
  }, [day, drills, progress]);

  const home = () => setMode({ kind: 'home' });
  if (mode.kind === 'ask') return <AskScreen customPresets={customPresets} onBack={home} />;
  if (mode.kind === 'daily' && drills) {
    const d = drills.list[mode.at];
    if (d) {
      return (
        <Problem key={d.id} title={`Problem ${mode.at + 1} of ${drills.list.length}`} note={LEVEL[d.level]} view={d.view} rules={DRILL_RULES} last={mode.at === drills.list.length - 1}
          onAnswer={(right) => onChange(answerDaily(progress, right, drills.day, drills.list.length))} onNext={() => setMode({ kind: 'daily', at: mode.at + 1 })} onStop={home} />
      );
    }
  }
  if (mode.kind === 'mistakes') {
    const m = mode.list[mode.at]; // the list as it was: a right answer can take one out of the record while it is on screen
    if (m) {
      return <Problem key={m.id} title="Your mistakes" note={`${mode.at + 1} of ${mode.list.length}`} view={m.view} rules={m.rules} last={mode.at === mode.list.length - 1} onAnswer={(right) => onChange(answerMistake(progress, m.id, right, day))} onNext={() => setMode({ ...mode, at: mode.at + 1 })} onStop={home} />;
    }
  }

  const answers = todaysAnswers(progress, day), size = drills?.day === day ? drills.list.length : DAILY_SIZE;
  const done = progress.daily.last === day, right = answers.filter(Boolean).length;
  const due = dueMistakes(progress, day), later = progress.mistakes.length - due.length, streak = currentStreak(progress, day);
  const x = insights(progress), points = x.change === null ? 0 : Math.round(x.change * 100);
  return (
    <div className="screen coach">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onBack}>Back</button>
        <h1>Practice</h1>
        {streak > 0 && <span className="coach__note">{plural(streak, 'day')} in a row</span>}
      </header>
      <div className="stats__cols">
        <section className="panel">
          <h2>Today’s problems</h2>
          <div className="coach__dots" role="img" aria-label={`${right} right, ${answers.length - right} wrong, ${Math.max(0, size - answers.length)} left`}>
            {Array.from({ length: size }, (_, i) => <i key={i} className={answers[i] === undefined ? '' : answers[i] ? 'ok' : 'no'} />)}
          </div>
          <p className="stats__small">{done ? `Finished for today: ${right} of ${answers.length} right. New problems tomorrow.` : answers.length ? `${answers.length} of ${size} done.` : 'Real positions from whole hands, from easy to hard. Which tile would you throw?'}</p>
          {!done && <button className="btn btn--primary" disabled={busy} onClick={startDaily}>{busy ? 'Setting them up…' : answers.length ? 'Continue' : 'Start'}</button>}
        </section>
        <section className="panel">
          <h2>Your mistakes</h2>
          <p className="stats__small">
            {due.length ? `${plural(due.length, 'position')} from your own games to play again.` : later ? `Nothing to repeat today. ${plural(later, 'position')} will come back in the next days.` : 'Costly discards from your games are kept here, so you can play them again.'}
          </p>
          {due.length > 0 && <button className="btn btn--primary" onClick={() => setMode({ kind: 'mistakes', list: due, at: 0 })}>Play them</button>}
        </section>
        <section className="panel">
          <h2>Any hand</h2>
          <p className="stats__small">Enter a hand from a real table, or one you are arguing about. The coach says what to throw, what you are waiting for, or whether to take a tile.</p>
          <button className="btn btn--primary" onClick={() => setMode({ kind: 'ask' })}>Ask the coach</button>
        </section>
        <section className="panel">
          <h2>Your play</h2>
          {x.agreement === null ? <p className="stats__small">Play a hand and the coach will look at your choices.</p> : (
            <p className="stats__best">{Math.round(x.agreement * 100)}% good choices <span className="stats__small">{x.change === null ? 'over your last 10 hands' : points === 0 ? 'same as before' : `${points > 0 ? 'up' : 'down'} ${plural(Math.abs(points), 'point')}`}</span></p>
          )}
          {x.habit && <p className="stats__small"><strong>Work on this:</strong> {HABIT[x.habit]}</p>}
        </section>
      </div>
    </div>
  );
}
