// Interactive tutorial. Practice steps use real engine positions: the buttons shown are exactly
// legalActions(), and the lesson checks which one the player chose.

import { useMemo, useState } from 'react';
import { type Action, actionKey, legalActions } from '../../engine/hand';
import { parseKinds } from '../../engine/notation';
import { buildTileSet, type TileId } from '../../rules/tileset';
import { LESSONS, type Lesson } from '../../tutorial/lessons';
import { SEAT_NAMES } from '../format';
import { Tile } from '../tiles/Tile';
import { play } from '../feedback/sound';

const ACTION_LABEL: Partial<Record<Action['type'], string>> = {
  selfDrawWin: 'Búnot!', claimWin: 'Tódas!', chow: 'Chow', pung: 'Pung', kang: 'Kang', secret: 'Secret', sagasa: 'Sagása', pass: 'Pass',
};

function Practice({ lesson, onDone, sound }: { lesson: Lesson; onDone: () => void; sound: boolean }) {
  const task = lesson.task!;
  const state = useMemo(() => task.scene(), [task]);
  const tiles = buildTileSet(task.rules);
  const legal = legalActions(state, task.rules, 0);
  const [selected, setSelected] = useState<TileId | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const hand = [...state.players[0]!.concealed].sort((a, b) => Number(state.jokerIds.includes(b)) - Number(state.jokerIds.includes(a)) || tiles.kindOf[a]! - tiles.kindOf[b]!);

  const choose = (a: Action) => {
    if (!legal.some((l) => actionKey(l) === actionKey(a))) return;
    if (task.accept(a, state)) {
      if (sound) play('win');
      setFeedback({ ok: true, text: task.success });
      onDone();
    } else {
      setFeedback({ ok: false, text: task.hint });
    }
  };

  const tap = (t: TileId) => {
    const discard = legal.find((a) => a.type === 'discard' && a.tile === t);
    if (selected === t && discard) choose(discard);
    else {
      if (sound) play('select');
      setSelected(t);
    }
  };

  return (
    <div className="practice">
      <p className="practice__prompt">{task.prompt}</p>
      {state.claim && (
        <p className="practice__claim">
          {SEAT_NAMES[state.claim.from]} discarded <Tile size="meld" kind={tiles.kindOf[state.claim.tile]!} highlight />
        </p>
      )}
      <div className="practice__rack" role="group" aria-label="Your hand">
        {hand.map((t) => (
          <Tile
            key={t}
            kind={tiles.kindOf[t]!}
            joker={state.jokerIds.includes(t)}
            selected={selected === t}
            dim={state.step === 'turn' && !legal.some((a) => a.type === 'discard' && a.tile === t)}
            onClick={() => tap(t)}
          />
        ))}
      </div>
      <div className="practice__actions">
        {legal.filter((a) => a.type !== 'discard').map((a) => (
          <button key={actionKey(a)} className={`btn${a.type === 'selfDrawWin' || a.type === 'claimWin' ? ' btn--win' : a.type === 'pass' ? ' btn--ghost' : ''}`} onClick={() => choose(a)}>
            {ACTION_LABEL[a.type] ?? a.type}
          </button>
        ))}
      </div>
      {feedback && <p className={`practice__feedback${feedback.ok ? ' practice__feedback--ok' : ''}`} role="status">{feedback.text}</p>}
    </div>
  );
}

export function TutorialScreen({ onExit, onPlay, sound }: { onExit: () => void; onPlay: () => void; sound: boolean }) {
  const [i, setI] = useState(0);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const lesson = LESSONS[i]!;
  const last = i === LESSONS.length - 1;
  const blocked = lesson.task !== undefined && !done[lesson.id];

  return (
    <div className="screen tutorial">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onExit}>Close</button>
        <h1>How to play</h1>
        <span className="tutorial__count">{i + 1} / {LESSONS.length}</span>
      </header>
      <div className="tutorial__progress" aria-hidden="true">
        {LESSONS.map((l, k) => <span key={l.id} className={`tutorial__dot${k === i ? ' tutorial__dot--on' : ''}${done[l.id] ? ' tutorial__dot--done' : ''}`} />)}
      </div>
      <article className="panel tutorial__card" aria-live="polite">
        <h2>{lesson.title}</h2>
        {lesson.body.map((p, k) => <p key={k}>{p}</p>)}
        {lesson.demo && (
          <div className="tutorial__demo">
            {lesson.demo.map((row, r) => (
              <div key={r} className="tutorial__row">
                {parseKinds(row).map((k, c) => (
                  <Tile key={c} size="meld" kind={k} joker={lesson.demoJokerKind !== undefined && parseKinds(lesson.demoJokerKind)[0] === k} />
                ))}
              </div>
            ))}
          </div>
        )}
        {lesson.task && <Practice key={lesson.id} lesson={lesson} sound={sound} onDone={() => setDone((d) => ({ ...d, [lesson.id]: true }))} />}
      </article>
      <footer className="tutorial__nav">
        <button className="btn btn--ghost" disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
        {lesson.task && !done[lesson.id] && (
          <button className="btn btn--ghost" onClick={() => setDone((d) => ({ ...d, [lesson.id]: true }))}>Skip practice</button>
        )}
        {last ? (
          <button className="btn btn--primary" onClick={onPlay}>Start a game</button>
        ) : (
          <button className="btn btn--primary" disabled={blocked} onClick={() => setI(i + 1)}>Next</button>
        )}
      </footer>
    </div>
  );
}
