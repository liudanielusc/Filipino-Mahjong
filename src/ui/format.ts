import { KINDS, type Kind } from '../rules/catalog';
import { formatUnits } from '../rules/scoringTables';
import type { WinMethod } from '../engine/hand';
import { WIND_GLYPHS, WIND_NAMES } from '../engine/seating';

export const SEAT_NAMES = ['You', 'Lola Nena', 'Tito Ben', 'Ate Joy'] as const;

export const units = (q: number): string => formatUnits(q);
export const signedUnits = (q: number): string => (q > 0 ? `+${formatUnits(q)}` : formatUnits(q));
export const kindName = (k: Kind): string => KINDS[k]?.name ?? '?';
export const windName = (w: number): string => WIND_NAMES[w] ?? '';
export const windGlyph = (w: number): string => WIND_GLYPHS[w] ?? '';

export const METHOD_LABEL: Record<WinMethod, string> = {
  discard: 'Tódas',
  selfDraw: 'Búnot',
  robbedSagasa: 'Robbed the sagása',
  bisaklat: 'Bisaklat',
};
