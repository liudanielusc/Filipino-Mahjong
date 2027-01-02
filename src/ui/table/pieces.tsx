// Table building blocks: seat badges, melds, flowers, discard ponds and the centre dial.

import type { Meld } from '../../engine/hand';
import type { MatchState } from '../../engine/match';
import { describeProgress, jaiAlaiActive } from '../../engine/progression';
import type { Seat } from '../../engine/seating';
import { drawableLeft } from '../../engine/wall';
import { buildTileSet, type TileId } from '../../rules/tileset';
import { kindName, units, windGlyph, windName } from '../format';
import { useSeatNames } from '../names';
import { Tile, type TileSize } from '../tiles/Tile';

export function useTiles(match: MatchState) {
  const set = buildTileSet(match.rules);
  const kind = (t: TileId) => set.kindOf[t]!;
  const isJoker = (t: TileId) => match.hand.jokerIds.includes(t);
  return { kind, isJoker };
}

export function SeatBadge({ match, seat, thinking, level }: { match: MatchState; seat: Seat; thinking: boolean; level?: string }) {
  const names = useSeatNames();
  const h = match.hand;
  const wind = h.seatWinds[seat]!;
  const dealer = h.dealer === seat;
  const active = (h.step === 'turn' && h.turn === seat) || thinking;
  return (
    <div
      role="group"
      className={`seat-badge${active ? ' seat-badge--active' : ''}`}
      aria-label={`${names[seat]}, ${windName(wind)} seat${dealer ? ', máno' : ''}${active ? ', to play' : ''}`}
      aria-current={active ? 'step' : undefined}
    >
      {active && <span className="seat-badge__turn" aria-hidden="true">▶</span>}
      <span className={`seat-badge__wind${dealer ? ' seat-badge__wind--dealer' : ''}`} title={`${windName(wind)} seat`}>
        {windGlyph(wind)}
      </span>
      <span className="seat-badge__text">
        <span className="seat-badge__name">
          {names[seat]}
          {level && <span className="seat-badge__level">{level}</span>}
        </span>
        <span className="seat-badge__meta">
          {dealer && <span className="chip chip--gold">Máno{h.dealerStreak > 0 ? ` ×${h.dealerStreak + 1}` : ''}</span>}
          {jaiAlaiActive(match.rules) && (
            <span className="chip" title={`Jai alai markers (target ${match.rules.jaiAlai.target})`}>◆ {match.progress.jaiAlai.markers[seat]}</span>
          )}
          <span className={`score${match.balances[seat]! < 0 ? ' score--neg' : ''}`}>{units(match.balances[seat]!)}</span>
        </span>
      </span>
    </div>
  );
}

export function Melds({ match, seat, size = 'meld', viewer }: { match: MatchState; seat: Seat; size?: TileSize; viewer: Seat }) {
  const { kind, isJoker } = useTiles(match);
  const melds: Meld[] = match.hand.players[seat]!.melds;
  if (melds.length === 0) return null;
  return (
    <div className="melds">
      {melds.map((m, i) => {
        const hidden = m.type === 'secret' && seat !== viewer;
        return (
          <span key={i} className={`meld meld--${m.type}`} aria-label={`${m.type}`}>
            {m.tiles.map((t, j) => {
              const faceDown = hidden || (m.type === 'secret' && (j === 0 || j === 3));
              return (
                <Tile
                  key={t}
                  size={size}
                  {...(faceDown ? {} : { kind: kind(t) })}
                  joker={!faceDown && isJoker(t)}
                  sideways={t === m.claimedTile || t === m.addedTile}
                />
              );
            })}
          </span>
        );
      })}
    </div>
  );
}

export function Flowers({ match, seat, max = 8 }: { match: MatchState; seat: Seat; max?: number }) {
  const { kind } = useTiles(match);
  const flowers = match.hand.players[seat]!.flowers;
  if (flowers.length === 0) return <span className="flowers flowers--none">No flowers</span>;
  return (
    <span className="flowers" aria-label={`${flowers.length} flowers`}>
      {flowers.slice(0, max).map((t) => (
        <Tile key={t} size="mini" kind={kind(t)} />
      ))}
      {flowers.length > max && <span className="flowers__more">+{flowers.length - max}</span>}
    </span>
  );
}

export function Pond({ match, seat }: { match: MatchState; seat: Seat }) {
  const { kind, isJoker } = useTiles(match);
  const names = useSeatNames();
  const last = match.hand.lastDiscard;
  return (
    <div role="group" className={`pond pond--seat${seat}`} aria-label={seat === 0 ? 'Your discards' : `${names[seat]}’s discards`}>
      {match.hand.players[seat]!.discards.map((t) => (
        <Tile key={t} size="pond" kind={kind(t)} joker={isJoker(t)} latest={last?.tile === t && last.seat === seat} />
      ))}
    </div>
  );
}

export function CenterDial({ match }: { match: MatchState }) {
  const { kind } = useTiles(match);
  const h = match.hand;
  const ind = h.joker.indicator;
  return (
    <div className="dial" aria-live="polite">
      <div className="dial__wind" aria-hidden="true">{windGlyph(match.progress.prevailingWind)}</div>
      <div className="dial__round">{describeProgress(match.progress, match.rules)}</div>
      <div className="dial__wall">
        <strong>{drawableLeft(h.wall)}</strong> tiles left
      </div>
      {ind !== undefined && (
        <div className="dial__joker">
          <Tile size="mini" kind={kind(ind)} joker label={`Joker indicator: ${kindName(kind(ind))}`} />
          <span>
            Joker
            <br />
            <strong>{kindName(kind(ind))}</strong>
          </span>
        </div>
      )}
      {h.doubles && <div className="chip chip--gold">Doubles</div>}
    </div>
  );
}

/** A compact opponent: badge, hidden hand size, melds and flowers. */
export function Opponent({ match, seat, thinking, level, position }: { match: MatchState; seat: Seat; thinking: boolean; level: string; position: 'left' | 'top' | 'right' }) {
  const names = useSeatNames();
  const p = match.hand.players[seat]!;
  return (
    <section className={`opponent opponent--${position}`} aria-label={names[seat]}>
      <SeatBadge match={match} seat={seat} thinking={thinking} level={level} />
      <div className="opponent__hand" aria-label={`${p.concealed.length} tiles in hand`}>
        <Tile size="mini" />
        <span>×{p.concealed.length}</span>
      </div>
      <Melds match={match} seat={seat} size="mini" viewer={0} />
      <Flowers match={match} seat={seat} max={position === 'top' ? 10 : 6} />
    </section>
  );
}
