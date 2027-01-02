// Contextual actions: only what legalActions() offers the human right now.

import type { Action } from '../../engine/hand';
import type { MatchState } from '../../engine/match';
import type { TileId } from '../../rules/tileset';
import { kindName } from '../format';
import { useSeatNames } from '../names';
import { Tile } from '../tiles/Tile';
import { useTiles } from './pieces';
import type { Seat } from '../../engine/seating';

export interface ActionBarProps {
  match: MatchState;
  legal: Action[];
  selected: TileId | null;
  thinking: Seat | null;
  onAct: (a: Action) => void;
  onPreview: (tiles: TileId[]) => void;
}

export function ActionBar({ match, legal, selected, thinking, onAct, onPreview }: ActionBarProps) {
  const { kind } = useTiles(match);
  const names = useSeatNames();
  const h = match.hand;
  const of = <T extends Action['type']>(type: T) => legal.filter((a): a is Extract<Action, { type: T }> => a.type === type);

  if (match.phase !== 'playing') return <div className="actions" />;

  if (legal.length === 0) {
    const who = thinking !== null ? `${names[thinking]} is ${h.step === 'claims' ? 'deciding' : 'playing'}…` : '';
    return (
      <div className="actions actions--idle" aria-live="polite">
        <span className="actions__status">{who}</span>
      </div>
    );
  }

  if (h.step === 'claims' && h.claim) {
    const claimKind = kind(h.claim.tile);
    const label = h.claim.kind === 'rob' ? `${names[h.claim.from]} is adding to a pung` : `${names[h.claim.from]} discarded`;
    return (
      <div className="actions actions--claim" role="group" aria-label="Claim the discard?">
        <span className="actions__status">
          {label} <Tile size="mini" kind={claimKind} />
        </span>
        {of('claimWin').map((a) => (
          <button key="win" className="btn btn--win" onClick={() => onAct(a)}>{h.claim!.kind === 'rob' ? 'Rob & win' : 'Tódas!'}</button>
        ))}
        {of('kang').map((a) => (
          <button key="kang" className="btn" onClick={() => onAct(a)}>Kang</button>
        ))}
        {of('pung').map((a) => (
          <button key="pung" className="btn" onClick={() => onAct(a)}>Pung</button>
        ))}
        {of('chow').map((a) => (
          <button
            key={a.tiles.join()}
            className="btn btn--chow"
            onClick={() => onAct(a)}
            onMouseEnter={() => onPreview(a.tiles)}
            onFocus={() => onPreview(a.tiles)}
            onMouseLeave={() => onPreview([])}
            onBlur={() => onPreview([])}
            aria-label={`Chow ${[...a.tiles.map(kind), claimKind].sort((x, y) => x - y).map(kindName).join(', ')}`}
          >
            Chow
            <span className="btn__tiles">
              {[...a.tiles.map(kind), claimKind].sort((x, y) => x - y).map((k, i) => (
                <Tile key={i} size="mini" kind={k} highlight={k === claimKind} />
              ))}
            </span>
          </button>
        ))}
        {of('pass').map((a) => (
          <button key="pass" className="btn btn--ghost" onClick={() => onAct(a)}>Pass</button>
        ))}
      </div>
    );
  }

  const discard = selected !== null ? of('discard').find((a) => a.tile === selected) : undefined;
  return (
    <div className="actions" role="group" aria-label="Your turn">
      {of('selfDrawWin').map((a) => (
        <button key="win" className="btn btn--win" onClick={() => onAct(a)}>{h.turnSource === 'deal' ? 'Bisaklat!' : 'Búnot!'}</button>
      ))}
      {of('secret').map((a) => (
        <button key={`s${a.kind}`} className="btn" onClick={() => onAct(a)}>
          Secret <Tile size="mini" kind={a.kind} />
        </button>
      ))}
      {of('sagasa').map((a) => (
        <button key={`g${a.meldIndex}`} className="btn" onClick={() => onAct(a)}>Sagása</button>
      ))}
      {of('beauty').map((a) => (
        <button key="beauty" className="btn" onClick={() => onAct(a)}>Beauty</button>
      ))}
      {of('news').map((a) => (
        <button key="news" className="btn" onClick={() => onAct(a)}>NEWS</button>
      ))}
      {discard ? (
        <button className="btn btn--primary" onClick={() => onAct(discard)}>
          Discard <Tile size="mini" kind={kind(discard.tile)} />
        </button>
      ) : (
        <span className="actions__status">Tap a tile, then tap it again to discard</span>
      )}
    </div>
  );
}
