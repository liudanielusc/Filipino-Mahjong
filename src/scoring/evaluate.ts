// Win evaluation (docs/RULES.md §8): try every reading of the hand and every place the winning tile
// can sit in it, score the ambitions that apply, and keep the best. All values are quarter-units
// read from the ruleset's scoring table, so the three payout presets are pure data.

import { isSuited } from '../rules/catalog';
import { AMBITION_LABELS } from '../rules/labels';
import type { AmbitionId, RulesConfig } from '../rules/schema';
import type { ExposedType, Reading } from '../solver/solver';
import type { WinFacts } from './facts';

export type WaitType = 'twoSided' | 'paningit' | 'edge' | 'single' | 'backToBack' | 'joker' | 'none';

export interface AmbitionHit {
  id: AmbitionId;
  label: string;
  value: number;
  flat: boolean;
}

export interface WinScore {
  facts: WinFacts;
  reading: Reading;
  wait: WaitType;
  ambitions: AmbitionHit[];
  /** perFlower × flowers held. */
  flowerBonus: number;
  /** Dealer bonus folded into the hand value because the máno won. */
  dealerBonus: number;
  /** H: the hand value every payer multiplies (after the cap). */
  handValue: number;
  /** Flat amounts each payer adds after multipliers. */
  flatValue: number;
  capped: boolean;
  /** What each joker in the reading stood for (null = an all-joker set or pair). */
  jokersUsed: (number | null)[];
}

const PUNG_LIKE: ReadonlySet<string> = new Set(['pung', 'kang', 'secret', 'sagasa']);

interface Placement {
  wait: WaitType;
}

/** Where the (natural) winning tile can sit in a reading, and what wait that implies. */
function placements(r: Reading, facts: WinFacts): Placement[] {
  if (facts.winningTileIsJoker) return [{ wait: 'joker' }];
  const w = facts.winningKind;
  const out: Placement[] = [];
  r.sets.forEach((set) => {
    set.kinds.forEach((k, i) => {
      if (k !== w || set.jokers[i]) return;
      if (set.type === 'pung') out.push({ wait: 'backToBack' });
      else if (i === 1) out.push({ wait: 'paningit' });
      else {
        const startRank = set.kinds[0]! % 9; // 0-based
        const edge = (i === 2 && startRank === 0) || (i === 0 && startRank === 6);
        out.push({ wait: edge ? 'edge' : 'twoSided' });
      }
    });
  });
  r.pairs.forEach((p) => {
    if (p.kind === w && p.jokers < 2) out.push({ wait: 'single' });
  });
  return out.length ? out : [{ wait: 'none' }];
}

function bahayTypes(r: Reading): string[] {
  return [...r.sets.map((s) => s.type as string), ...r.exposed.map((e) => e.type as ExposedType)];
}

function allKinds(r: Reading): number[] {
  const ks: number[] = [];
  r.sets.forEach((s) => s.kinds.forEach((k) => k !== null && ks.push(k)));
  r.pairs.forEach((p) => p.kind !== null && ks.push(p.kind));
  r.exposed.forEach((e) => ks.push(...e.kinds));
  return ks;
}

function isEscalera(r: Reading): boolean {
  if (r.shape !== 'standard') return false;
  const chowStarts = [
    ...r.sets.filter((s) => s.type === 'chow').map((s) => s.kinds[0]!),
    ...r.exposed.filter((e) => e.type === 'chow').map((e) => Math.min(...e.kinds)),
  ];
  for (let suit = 0; suit < 3; suit++) {
    if ([0, 3, 6].every((rank) => chowStarts.includes(suit * 9 + rank))) return true;
  }
  return false;
}

function isFlush(r: Reading): boolean {
  const ks = allKinds(r);
  if (ks.length === 0 || !ks.every(isSuited)) return false;
  const suit = Math.floor(ks[0]! / 9);
  return ks.every((k) => Math.floor(k / 9) === suit);
}

const WAIT_AMBITION: Partial<Record<WaitType, AmbitionId>> = {
  single: 'single',
  backToBack: 'backToBack',
  paningit: 'paningit',
  edge: 'edge',
};

/** Which ambitions apply to one reading with the winning tile in one place. */
export function applicableAmbitions(r: Reading, wait: WaitType, facts: WinFacts, rules: RulesConfig): AmbitionId[] {
  const out: AmbitionId[] = ['base'];
  const standard = r.shape === 'standard';
  const types = bahayTypes(r);
  const waitBonusesAllowed = standard && !(rules.joker.voidsWaitBonuses && facts.jokersHeld > 0);

  if (r.shape === 'sietePares') {
    out.push('sietePares');
    if (PUNG_LIKE.has(types[0]!)) out.push('international');
  }
  if (isEscalera(r)) out.push('escalera');
  if (isFlush(r)) out.push('fullFlush');
  if (facts.method === 'bisaklat') out.push('bisaklat');
  else if (facts.tableDiscards <= rules.scoring.quickWin.maxTableDiscards) out.push('quickWin');
  if (standard && types.every((t) => t === 'chow')) out.push('allChow');
  if (standard && types.every((t) => PUNG_LIKE.has(t))) out.push('allPung');
  const declared = facts.melds.filter((m) => rules.scoring.allUpSecretBreaks || m.type !== 'secret');
  if (declared.length === 0) out.push('allUp');
  if (standard && facts.melds.length === 5) out.push('allDown');
  if (waitBonusesAllowed) {
    const id = WAIT_AMBITION[wait];
    if (id) out.push(id);
    if (facts.visibleOfWinningKind >= 3 && !facts.winningTileIsJoker) out.push('hardest');
  }
  if (rules.scoring.noFlowersAtWinRequiresNeverDrawn ? !facts.everHadFlower : facts.flowers === 0) out.push('noFlowersAtWin');
  if (facts.jokersEnabled && facts.jokersHeld === 0) out.push('noJoker');
  return out;
}

function jokersUsed(r: Reading): (number | null)[] {
  const out: (number | null)[] = [];
  r.sets.forEach((s) => s.jokers.forEach((j, i) => j && out.push(s.kinds[i]!)));
  r.pairs.forEach((p) => {
    for (let i = 0; i < p.jokers; i++) out.push(p.kind);
  });
  return out;
}

function score(r: Reading, wait: WaitType, facts: WinFacts, rules: RulesConfig): WinScore {
  const table = rules.scoring.table.ambitions;
  const hits: AmbitionHit[] = [];
  for (const id of applicableAmbitions(r, wait, facts, rules)) {
    const entry = table[id];
    if (!entry.enabled) continue;
    hits.push({ id, label: AMBITION_LABELS[id].name, value: entry.value, flat: entry.flat === true });
  }
  const flowerBonus = rules.scoring.perFlower * facts.flowers;
  const dealerBonus = facts.seat === facts.dealer ? rules.dealer.bonus + rules.dealer.streakBonus * facts.dealerStreak : 0;
  let handValue = hits.filter((h) => !h.flat).reduce((n, h) => n + h.value, 0) + flowerBonus + dealerBonus;
  const cap = rules.scoring.cap;
  const capped = cap !== null && handValue > cap;
  if (capped) handValue = cap;
  return {
    facts,
    reading: r,
    wait,
    ambitions: hits,
    flowerBonus,
    dealerBonus,
    handValue,
    flatValue: hits.filter((h) => h.flat).reduce((n, h) => n + h.value, 0),
    capped,
    jokersUsed: jokersUsed(r),
  };
}

/** The best-paying way to read this win. Throws if the facts hold no legal reading. */
export function evaluateWin(facts: WinFacts, rules: RulesConfig): WinScore {
  let best: WinScore | null = null;
  for (const r of facts.readings) {
    for (const p of placements(r, facts)) {
      const s = score(r, p.wait, facts, rules);
      if (!best || s.handValue + s.flatValue > best.handValue + best.flatValue) best = s;
    }
  }
  if (!best) throw new Error(`Seat ${facts.seat} has no legal reading to score`);
  return best;
}
