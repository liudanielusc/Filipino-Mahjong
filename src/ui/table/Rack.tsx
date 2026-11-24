// The human's hand: tap a tile to select it, tap it again (or press Discard) to throw it.
// Only tiles the engine lists as legal discards can be thrown; jokers show a gold "J".

import type { Action } from '../../engine/hand';
import type { MatchState } from '../../engine/match';
import type { TileId } from '../../rules/tileset';
import { Tile } from '../tiles/Tile';
import { kindName } from '../format';
import { useTiles } from './pieces';
import { HUMAN } from '../game/useGame';

export interface RackProps {
  match: MatchState;
  legal: Action[];
  selected: TileId | null;
  onSelect: (t: TileId | null) => void;
  onDiscard: (t: TileId) => void;
  /** Tiles to highlight (e.g. the ones a claim would use). */
  highlight: ReadonlySet<TileId>;
}

export function Rack({ match, legal, selected, onSelect, onDiscard, highlight }: RackProps) {
  const { kind, isJoker } = useTiles(match);
  const kindNameOf = (t: TileId) => kindName(kind(t));
  const h = match.hand;
  const p = h.players[HUMAN]!;
  const drawn = h.turn === HUMAN && h.step === 'turn' && h.turnSource !== 'claim' ? h.drawnTile : null;
  const discardable = new Set(legal.flatMap((a) => (a.type === 'discard' ? [a.tile] : [])));
  const myTurn = discardable.size > 0;

  const sorted = p.concealed
    .filter((t) => t !== drawn)
    .sort((a, b) => Number(isJoker(b)) - Number(isJoker(a)) || kind(a) - kind(b) || a - b);

  const tap = (t: TileId) => {
    if (!myTurn) {
      onSelect(selected === t ? null : t);
      return;
    }
    if (selected === t && discardable.has(t)) onDiscard(t);
    else onSelect(t);
  };

  const render = (t: TileId) => (
    <Tile
      key={t}
      kind={kind(t)}
      joker={isJoker(t)}
      selected={selected === t}
      highlight={highlight.has(t)}
      dim={myTurn && !discardable.has(t)}
      onClick={() => tap(t)}
      {...(selected === t && discardable.has(t) ? { label: `${kindNameOf(t)}${isJoker(t) ? ', joker' : ''}, selected: tap again to discard` } : {})}
    />
  );

  return (
    <div className="rack" role="group" aria-label="Your hand">
      <div className="rack__tiles">{sorted.map(render)}</div>
      {drawn !== null && p.concealed.includes(drawn) && <div className="rack__drawn">{render(drawn)}</div>}
    </div>
  );
}
