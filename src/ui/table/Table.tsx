// The main table: opponents left/top/right, four discard ponds around the centre dial, and the
// human's melds, flowers, actions and rack along the bottom.

import { useMemo, useState } from 'react';
import type { Action } from '../../engine/hand';
import type { TileId } from '../../rules/tileset';
import { type GameApi, HUMAN } from '../game/useGame';
import { ActionBar } from './ActionBar';
import { Rack } from './Rack';
import { CenterDial, Flowers, Melds, Opponent, Pond, SeatBadge, useTiles } from './pieces';
import type { Difficulty } from '../../ai';
import { useFeedback } from '../feedback/useFeedback';
import { play } from '../feedback/sound';

const LEVEL_LABEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

export type Playable = Pick<GameApi, 'match' | 'legal' | 'thinking' | 'act' | 'error'>;

/** `levels` labels each seat: a difficulty for the computer, or any short note (a shared table says who is a person). */
export function Table({ game, levels, sound, onToggleSound, onMenu, shared = false }: { game: Playable; levels: readonly string[]; shared?: boolean; sound: boolean; onToggleSound: () => void; onMenu: (what: 'rules' | 'jokers' | 'new' | 'home') => void }) {
  const { match, legal, thinking, act, error } = game;
  const label = (s: 1 | 2 | 3) => LEVEL_LABEL[levels[s] as Difficulty] ?? levels[s]!;
  const announcement = useFeedback(match, sound);
  const [picked, setSelected] = useState<TileId | null>(null);
  const [preview, setPreview] = useState<TileId[]>([]);
  const { kind, isJoker } = useTiles(match);
  const h = match.hand;
  // a selection only counts while the tile is still in the hand (derived, not cleared by an effect)
  const selected = picked !== null && h.players[HUMAN]!.concealed.includes(picked) ? picked : null;

  // during a claim, light up the tiles that match the discard (or the hovered chow)
  const highlight = useMemo(() => {
    if (preview.length) return new Set(preview);
    if (h.step !== 'claims' || !h.claim || legal.length === 0) return new Set<TileId>();
    const k = kind(h.claim.tile);
    return new Set(h.players[HUMAN]!.concealed.filter((t) => !isJoker(t) && kind(t) === k));
  }, [preview, h, legal, kind, isJoker]);

  const onAct = (a: Action) => {
    setSelected(null);
    setPreview([]);
    act(a);
  };

  return (
    <div className="table">
      <header className="table__menu">
        <button className="btn btn--ghost btn--small" onClick={() => onMenu('home')} title={shared ? 'You can come back to the table' : 'Your game is saved'}>Menu</button>
        <button className="btn btn--ghost btn--small" onClick={onToggleSound} aria-pressed={sound} aria-label={sound ? 'Sound on' : 'Sound off'}>
          {sound ? 'Sound on' : 'Sound off'}
        </button>
        <button className="btn btn--ghost btn--small" onClick={() => onMenu('rules')}>Rules</button>
        {match.rules.joker.enabled && <button className="btn btn--ghost btn--small" onClick={() => onMenu('jokers')}>Jokers</button>}
        {!shared && <button className="btn btn--ghost btn--small" onClick={() => onMenu('new')}>New game</button>}
      </header>

      <Opponent match={match} seat={2} thinking={thinking === 2} level={label(2)} position="top" />
      <Opponent match={match} seat={3} thinking={thinking === 3} level={label(3)} position="left" />
      <Opponent match={match} seat={1} thinking={thinking === 1} level={label(1)} position="right" />

      <main className="center" aria-label="Table">
        <div className="center__top"><Pond match={match} seat={2} /></div>
        <div className="center__left"><Pond match={match} seat={3} /></div>
        <div className="center__dial"><CenterDial match={match} /></div>
        <div className="center__right"><Pond match={match} seat={1} /></div>
        <div className="center__bottom"><Pond match={match} seat={0} /></div>
      </main>

      <section className="me" aria-label="Your seat">
        <SeatBadge match={match} seat={HUMAN} thinking={false} />
        <Melds match={match} seat={HUMAN} viewer={HUMAN} />
        <Flowers match={match} seat={HUMAN} max={12} />
        <ActionBar match={match} legal={legal} selected={selected} thinking={thinking} onAct={onAct} onPreview={setPreview} />
      </section>

      <Rack
        match={match}
        legal={legal}
        selected={selected}
        onSelect={(t) => {
          if (sound && t !== null) play('select');
          setSelected(t);
        }}
        onDiscard={(t) => onAct({ type: 'discard', seat: HUMAN, tile: t })}
        highlight={highlight}
      />

      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
      {error && <div className="toast" role="alert">{error}</div>}
    </div>
  );
}
