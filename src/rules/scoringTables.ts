// Payout tables (docs/RULES.md §8). Values are integer quarter-units: 4 q = 1 unit.
// The tables are pure data. The scoring engine (Phase 4) owns the logic that applies them.

import type { AmbitionId, InstantId, PayoutEntry, ScoringTable } from './schema';

const on = (value: number, flat = false): PayoutEntry => (flat ? { enabled: true, value, flat } : { enabled: true, value });
const off = (value = 0): PayoutEntry => ({ enabled: false, value });

function ambitions(entries: Partial<Record<AmbitionId, PayoutEntry>>): Record<AmbitionId, PayoutEntry> {
  const all: AmbitionId[] = [
    'base', 'escalera', 'sietePares', 'international', 'fullFlush', 'bisaklat', 'quickWin', 'allChow', 'allPung',
    'allUp', 'allDown', 'single', 'backToBack', 'paningit', 'edge', 'hardest', 'noFlowersAtWin', 'noJoker',
  ];
  return Object.fromEntries(all.map((id) => [id, entries[id] ?? off()])) as Record<AmbitionId, PayoutEntry>;
}

function instants(entries: Partial<Record<InstantId, PayoutEntry>>): Record<InstantId, PayoutEntry> {
  const all: InstantId[] = ['kang', 'secret', 'sagasa', 'thirteenFlowers', 'noFlowersAtDeal', 'oneFlowerAtDeal', 'beauty', 'news'];
  return Object.fromEntries(all.map((id) => [id, entries[id] ?? off()])) as Record<InstantId, PayoutEntry>;
}

/** Default. mahjongero "Mahjong, as we play it" and the Mahjong Pros write-up of it. */
export const CLASSIC_FAMILY: ScoringTable = {
  id: 'classicFamily',
  name: 'Classic Family (¼-unit)',
  source: 'mahjongero.com; mahjongpros.com',
  ambitions: ambitions({
    base: on(4),
    escalera: on(2),
    sietePares: on(2),
    fullFlush: on(2),
    bisaklat: on(4),
    quickWin: on(4),
    allChow: on(1),
    allPung: on(1),
    allUp: on(1),
    allDown: on(1),
    single: on(1),
    backToBack: on(1),
    paningit: on(1),
    noFlowersAtWin: on(1),
  }),
  instants: instants({
    kang: on(1),
    secret: on(2),
    sagasa: on(2),
    thirteenFlowers: on(1),
    noFlowersAtDeal: on(1),
    beauty: on(2),
    news: on(2),
  }),
};

/** Ambitions worth a full unit each. Mahjong Tayo scoring guide. */
export const BIG_AMBITIONS: ScoringTable = {
  id: 'bigAmbitions',
  name: 'Big Ambitions',
  source: 'mahjongtayo.com',
  ambitions: ambitions({
    base: on(4),
    sietePares: on(4),
    escalera: on(4),
    allPung: on(4),
    fullFlush: on(4),
    noFlowersAtWin: on(4),
    bisaklat: on(4),
    allChow: on(1),
    paningit: on(1),
    backToBack: on(1),
    edge: on(1),
    single: on(1),
    hardest: on(2),
    allUp: on(1),
    allDown: on(1),
    quickWin: on(2),
  }),
  instants: instants({
    noFlowersAtDeal: on(2),
    oneFlowerAtDeal: on(1),
    thirteenFlowers: on(1),
    secret: on(2),
    sagasa: on(2),
    kang: on(1),
    beauty: on(2),
    news: on(2),
  }),
};

/** Whole-dollar table ($1 = 4 q). FilipinoMJ "How to Play". */
export const DOLLAR_TABLE: ScoringTable = {
  id: 'dollarTable',
  name: 'Dollar Table',
  source: 'filipinomj.com',
  ambitions: ambitions({
    base: on(8),
    allPung: on(8),
    allUp: on(4),
    quickWin: on(4, true),
    sietePares: on(8), // $4 total with the base
    escalera: on(8), // $4 total with the base
    bisaklat: on(72), // $20 total with the base
  }),
  instants: instants({
    noFlowersAtDeal: on(4),
    thirteenFlowers: on(4),
    kang: on(4),
    secret: on(8),
    sagasa: on(8),
  }),
};

export const SCORING_TABLES: readonly ScoringTable[] = [CLASSIC_FAMILY, BIG_AMBITIONS, DOLLAR_TABLE];

export function getScoringTable(id: string): ScoringTable | undefined {
  return SCORING_TABLES.find((t) => t.id === id);
}

export const Q_PER_UNIT = 4;

/** 7 → "1¾", 2 → "½", 0 → "0". */
export function formatUnits(q: number): string {
  const sign = q < 0 ? '−' : '';
  const abs = Math.abs(q);
  const whole = Math.floor(abs / Q_PER_UNIT);
  const frac = ['', '¼', '½', '¾'][abs % Q_PER_UNIT] ?? '';
  if (whole === 0 && frac) return sign + frac;
  return `${sign}${whole}${frac}`;
}
