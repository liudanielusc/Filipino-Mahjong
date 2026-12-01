import { memo } from 'react';
import { kindInfo, type Kind } from '../../rules/catalog';
import { tileFaceUrl } from './tileArt';

export type TileSize = 'rack' | 'meld' | 'pond' | 'mini';

export interface TileProps {
  kind?: Kind; // undefined = face down
  size?: TileSize;
  joker?: boolean;
  selected?: boolean;
  highlight?: boolean; // e.g. legal claim tiles, the winning tile
  dim?: boolean; // e.g. cannot be discarded
  latest?: boolean; // the most recent discard
  sideways?: boolean; // the claimed tile in a meld
  onClick?: () => void;
  label?: string;
}

/** One tile. Interactive tiles render as buttons so they work with keyboard and VoiceOver. */
export const Tile = memo(function Tile({ kind, size = 'rack', joker, selected, highlight, dim, latest, sideways, onClick, label }: TileProps) {
  const name = kind === undefined ? 'face-down tile' : `${kindInfo(kind).name}${joker ? ', joker' : ''}`;
  const cls = [
    'tile',
    `tile--${size}`,
    kind === undefined && 'tile--back',
    joker && 'tile--joker',
    selected && 'tile--selected',
    highlight && 'tile--highlight',
    dim && 'tile--dim',
    latest && 'tile--latest',
    sideways && 'tile--sideways',
  ]
    .filter(Boolean)
    .join(' ');
  const face = kind === undefined ? null : <span className="tile__face" aria-hidden="true" style={{ backgroundImage: tileFaceUrl(kind) }} />;
  const badge = joker ? <span className="tile__badge" aria-hidden="true">J</span> : null;
  if (onClick) {
    return (
      <button type="button" className={cls} onClick={onClick} aria-label={label ?? name} aria-pressed={selected ?? false}>
        {face}
        {badge}
      </button>
    );
  }
  return (
    <span className={cls} role="img" aria-label={label ?? name}>
      {face}
      {badge}
    </span>
  );
});
