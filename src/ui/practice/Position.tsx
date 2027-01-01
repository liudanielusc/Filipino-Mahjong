// A table position as one seat saw it: what the others have thrown and shown, and your own hand.

import type { PlayerView } from '../../engine/view';
import type { RulesConfig } from '../../rules/schema';
import { type TileId, buildTileSet } from '../../rules/tileset';
import { SEAT_NAMES, kindName, windName } from '../format';
import { sortHandTiles } from '../table/sortHand';
import { Tile } from '../tiles/Tile';

export const SEAT_AT = ['You', 'Right', 'Across', 'Left'] as const;

export function tilesOf(view: PlayerView, rules: RulesConfig) {
  const set = buildTileSet(rules);
  const kind = (t: TileId) => set.kindOf[t]!;
  const isJoker = (t: TileId) => view.jokerIds.includes(t);
  return { kind, isJoker, name: (t: TileId) => kindName(kind(t)), hand: sortHandTiles(view.myHand.concealed, kind, isJoker) };
}

export function SeenTable({ view, rules }: { view: PlayerView; rules: RulesConfig }) {
  const { kind, isJoker, name } = tilesOf(view, rules);
  const row = (tiles: readonly TileId[], size: 'pond' | 'mini') => tiles.map((t) => <Tile key={t} size={size} kind={kind(t)} joker={isJoker(t)} />);
  return (
    <div className="seen">
      <p className="seen__facts">
        You are {windName(view.seatWinds[view.seat]!)}{view.dealer === view.seat ? ', the máno' : ''} · {view.wallDrawable} tiles left
        {view.jokerIndicator !== undefined && view.jokerIds.length > 0 && <> · joker {name(view.jokerIds[0]!)}</>}
      </p>
      {[1, 2, 3, 0].map((d) => {
        const seat = (view.seat + d) % 4, p = view.players[seat]!;
        return (
          <div key={d} className="seen__seat" role="group" aria-label={`${d === 0 ? 'You' : SEAT_AT[d]} on the table`}>
            <span className="seen__who">{view.seat === 0 ? SEAT_NAMES[seat] : SEAT_AT[d]}</span>
            <span className="seen__tiles">
              {p.melds.map((m, i) => <span key={i} className="seen__meld">{m.tiles.length ? row(m.tiles, 'pond') : [0, 1, 2, 3].map((k) => <Tile key={k} size="pond" />)}</span>)}
              {row(p.discards, 'mini')}
              {p.discards.length + p.melds.length === 0 && <small>nothing yet</small>}
            </span>
          </div>
        );
      })}
    </div>
  );
}
