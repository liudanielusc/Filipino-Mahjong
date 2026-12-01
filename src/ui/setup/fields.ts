// The setup screen's rule controls, as data: each field reads and writes one part of a RulesConfig.
// Keeping this pure (no React) lets the tests check that every control round-trips and that the
// form can never produce an invalid ruleset without the validator saying so.

import type { RulesConfig } from '../../rules/schema';
import { SCORING_TABLES, formatUnits, getScoringTable } from '../../rules/scoringTables';

export interface Option {
  value: string;
  label: string;
}

export interface Field {
  id: string;
  group: string;
  label: string;
  help?: string;
  kind: 'bool' | 'select';
  options?: Option[];
  get(r: RulesConfig): string | boolean;
  set(r: RulesConfig, v: string | boolean): RulesConfig;
  visible?(r: RulesConfig): boolean;
}

export const GROUPS = ['Game length', 'Jokers', 'Winning', 'Scoring', 'Máno', 'Flowers and honors', 'Kang'] as const;

type Path = string;

function getAt(r: RulesConfig, path: Path): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], r);
}

function setAt(r: RulesConfig, path: Path, v: unknown): RulesConfig {
  const out = structuredClone(r);
  const keys = path.split('.');
  let o = out as unknown as Record<string, unknown>;
  for (const k of keys.slice(0, -1)) o = o[k] as Record<string, unknown>;
  o[keys.at(-1)!] = v;
  return out;
}

const bool = (id: Path, group: string, label: string, extra: Partial<Field> = {}): Field => ({
  id, group, label, kind: 'bool',
  get: (r) => Boolean(getAt(r, id)),
  set: (r, v) => setAt(r, id, Boolean(v)),
  ...extra,
});

const select = (id: Path, group: string, label: string, options: Option[], numeric: boolean, extra: Partial<Field> = {}): Field => ({
  id, group, label, kind: 'select', options,
  get: (r) => String(getAt(r, id)),
  set: (r, v) => setAt(r, id, numeric ? Number(v) : v),
  ...extra,
});

const units = (qs: number[], zero = 'None') => qs.map((q) => ({ value: String(q), label: q === 0 ? zero : `${formatUnits(q)} unit${q === 4 ? '' : 's'}` }));
const jokersOn = (r: RulesConfig) => r.joker.enabled;

export const FIELDS: Field[] = [
  // Game length
  select('match.length', 'Game length', 'Length', [
    { value: 'east', label: 'One round (East)' },
    { value: 'eastSouth', label: 'Two rounds (East, South)' },
    { value: 'full', label: 'Four rounds (all winds)' },
    { value: 'hands', label: 'A set number of hands' },
    { value: 'jaiAlai', label: 'Jai alai: first to the target' },
  ], false, {
    // "winner deals" has no wind rounds, so moving to a wind length restores normal rotation
    set: (r, v) => {
      const out = setAt(r, 'match.length', v);
      if (['east', 'eastSouth', 'full'].includes(String(v))) out.dealer.rotation = 'counterclockwise';
      return out;
    },
  }),
  select('match.hands', 'Game length', 'Hands', [4, 8, 12, 16].map((n) => ({ value: String(n), label: `${n} hands` })), true, { visible: (r) => r.match.length === 'hands' }),
  bool('jaiAlai.sidePot', 'Game length', 'Jai alai bonus', { visible: (r) => r.match.length !== 'jaiAlai', help: 'Markers for every win; the first player to the target scores a bonus.' }),
  select('jaiAlai.target', 'Game length', 'Jai alai target', [3, 5, 7].map((n) => ({ value: String(n), label: `${n} markers` })), true, {
    visible: (r) => r.match.length === 'jaiAlai' || r.jaiAlai.sidePot,
  }),

  // Jokers
  bool('joker.enabled', 'Jokers', 'Play with a joker', { help: 'A tile is turned up after the deal; that tile is wild for the hand.' }),
  select('joker.liveCopies', 'Jokers', 'Wild copies', [
    { value: '3', label: '3 (turned-up tile stays out)' },
    { value: '4', label: 'All 4' },
  ], true, { visible: jokersOn }),
  select('joker.discard', 'Jokers', 'Discarding a joker', [
    { value: 'forbidden', label: 'Not allowed' },
    { value: 'allowedDead', label: 'Allowed (cannot be claimed)' },
    { value: 'allowed', label: 'Allowed like any tile' },
  ], false, { visible: jokersOn }),
  bool('joker.allowInClaims', 'Jokers', 'Jokers may help claim chow/pung/kang', { visible: jokersOn }),
  bool('joker.allowInDiscardWin', 'Jokers', 'Jokers count when winning on a discard', { visible: jokersOn }),
  bool('joker.allowInSietePares', 'Jokers', 'Jokers can fill siete pares', { visible: (r) => jokersOn(r) && r.sietePares.enabled }),
  bool('joker.voidsWaitBonuses', 'Jokers', 'A joker cancels waiting bonuses', { visible: jokersOn }),
  select('joker.revealTiming', 'Jokers', 'Turn up the joker', [
    { value: 'afterFlowers', label: 'After flowers are replaced' },
    { value: 'beforeFlowers', label: 'Before flowers are replaced' },
  ], false, { visible: jokersOn }),
  {
    id: 'joker.honors', group: 'Jokers', label: 'Jokers may be winds or dragons', kind: 'bool',
    visible: (r) => jokersOn(r) && r.tiles.honors === 'playable',
    get: (r) => r.joker.substitutes === 'playable',
    set: (r, v) => {
      const out = structuredClone(r);
      out.joker.substitutes = v ? 'playable' : 'suited';
      out.joker.indicatorKinds = v ? 'playable' : 'suited';
      return out;
    },
  },

  // Winning
  bool('sietePares.enabled', 'Winning', 'Siete pares (7 pairs + 1 set)'),
  select('sietePares.setType', 'Winning', 'Siete pares set', [
    { value: 'any', label: 'Chow or pung' },
    { value: 'pung', label: 'Pung only' },
  ], false, { visible: (r) => r.sietePares.enabled }),
  select('scoring.minHandValue', 'Winning', 'Minimum hand', units([0, 2, 4, 5, 6, 8], 'No minimum'), true),
  select('claims.multipleWin', 'Winning', 'Two players win on one discard', [
    { value: 'headBump', label: 'Next in turn takes it' },
    { value: 'all', label: 'Both win' },
  ], false),

  // Scoring
  {
    id: 'scoring.table', group: 'Scoring', label: 'Payout table', kind: 'select',
    options: SCORING_TABLES.map((t) => ({ value: t.id, label: t.name })),
    get: (r) => r.scoring.table.id,
    set: (r, v) => {
      const out = structuredClone(r);
      const table = getScoringTable(String(v));
      if (table) {
        out.scoring.table = structuredClone(table);
        // keep a Visayan table from paying for 13 flowers it cannot have
        if (out.tiles.honors === 'playable') out.scoring.table.instants.thirteenFlowers.enabled = false;
      }
      return out;
    },
  },
  bool('scoring.doublesRule', 'Scoring', 'Doubles at the break double everything'),
  {
    id: 'scoring.cap', group: 'Scoring', label: 'Hand value cap', kind: 'select',
    options: [{ value: 'none', label: 'No cap' }, ...units([8, 12, 20])],
    get: (r) => (r.scoring.cap === null ? 'none' : String(r.scoring.cap)),
    set: (r, v) => setAt(r, 'scoring.cap', v === 'none' ? null : Number(v)),
  },
  select('scoring.perFlower', 'Scoring', 'Bonus per flower held', units([0, 1, 2]), true),

  // Máno
  bool('dealer.retainOnDraw', 'Máno', 'Máno keeps the deal after a draw'),
  select('dealer.rotation', 'Máno', 'Next máno', [
    { value: 'counterclockwise', label: 'Passes to the right' },
    { value: 'winnerDeals', label: 'The winner deals' },
  ], false, {
    // wind rounds need the deal to rotate; switch to a hand count when the winner deals
    set: (r, v) => {
      const out = setAt(r, 'dealer.rotation', v);
      if (v === 'winnerDeals' && ['east', 'eastSouth', 'full'].includes(out.match.length)) out.match.length = 'hands';
      return out;
    },
  }),
  select('dealer.bonus', 'Máno', 'Máno bonus', units([0, 1, 2, 4]), true),
  select('dealer.streakBonus', 'Máno', 'Bonus per máno streak hand', units([0, 1, 2]), true),

  // Flowers and honors
  {
    id: 'tiles.honors', group: 'Flowers and honors', label: 'Winds and dragons', kind: 'select',
    options: [
      { value: 'flower', label: 'Count as flowers (standard)' },
      { value: 'playable', label: 'Are played (Visayan)' },
    ],
    get: (r) => r.tiles.honors,
    set: (r, v) => {
      const out = setAt(r, 'tiles.honors', v);
      if (v === 'flower') {
        out.visayan = { beauty: false, news: false };
        out.joker.substitutes = 'suited';
        out.joker.indicatorKinds = 'suited';
        out.scoring.table.instants.thirteenFlowers.enabled = true;
      } else {
        out.scoring.table.instants.thirteenFlowers.enabled = false;
      }
      return out;
    },
  },
  bool('tiles.includeFlowers', 'Flowers and honors', 'Use the 4 flower tiles'),
  bool('tiles.includeSeasons', 'Flowers and honors', 'Use the 4 season tiles'),
  bool('visayan.beauty', 'Flowers and honors', 'Beauty (one of each dragon)', { visible: (r) => r.tiles.honors === 'playable' }),
  bool('visayan.news', 'Flowers and honors', 'NEWS (one of each wind)', { visible: (r) => r.tiles.honors === 'playable' }),

  // Kang
  bool('kang.robAdded', 'Kang', 'A sagása can be robbed'),
  bool('kang.addFromDiscard', 'Kang', 'Sagása may use a discard'),
  select('kang.claimedPaidBy', 'Kang', 'A claimed kang is paid by', [
    { value: 'all', label: 'All three players' },
    { value: 'discarder', label: 'The discarder only' },
  ], false),
];
