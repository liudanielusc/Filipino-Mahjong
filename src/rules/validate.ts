// Consistency checks for a RulesConfig. Errors make a ruleset unplayable; warnings flag rules that
// can never trigger. The setup screen (Phase 7) blocks saving a preset that has errors.

import type { AmbitionId, InstantId, RulesConfig } from './schema';
import { buildTileSet } from './tileset';

export interface RulesValidation {
  errors: string[];
  warnings: string[];
}

const WIND_LENGTHS = new Set(['east', 'eastSouth', 'full']);

export const LONG_GAME_WARNING =
  'With a minimum above a plain win, many hands end in a draw, and the máno keeps the deal after a draw, so a game can run very long. Lower the minimum or let the deal pass after a draw.';

export function validateRules(rules: RulesConfig): RulesValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const tiles = buildTileSet(rules);

  if (rules.joker.exchange !== 'none' && !rules.joker.allowInExposedMelds) {
    errors.push('Joker exchange needs jokers in exposed melds; without them there is nothing to exchange.');
  }
  if (rules.joker.liveCopies !== 3 && rules.joker.liveCopies !== 4) {
    errors.push('Live joker copies must be 3 or 4.');
  }
  if (rules.joker.substitutes === 'suited' && rules.joker.indicatorKinds === 'playable' && rules.tiles.honors === 'playable') {
    errors.push('An honor tile could become the joker but jokers may only stand for suited tiles.');
  }
  if ((rules.visayan.beauty || rules.visayan.news) && rules.tiles.honors !== 'playable') {
    errors.push('Beauty and NEWS need winds and dragons in play (honors: playable).');
  }
  if (rules.dealer.rotation === 'winnerDeals' && WIND_LENGTHS.has(rules.match.length)) {
    errors.push('"Winner deals next" does not rotate the deal, so wind-round game lengths cannot end. Use a hand count or jai alai.');
  }
  if (rules.match.length === 'hands' && !(Number.isInteger(rules.match.hands) && rules.match.hands >= 1)) {
    errors.push('A hand-count game needs at least 1 hand.');
  }
  if (!Number.isInteger(rules.wall.reservedTiles) || rules.wall.reservedTiles < 0 || rules.wall.reservedTiles > 40) {
    errors.push('Reserved tiles must be a whole number from 0 to 40.');
  }
  if (rules.jaiAlai.target < 1) errors.push('The jai alai target must be at least 1 marker.');
  if (rules.sietePares.maxExposedMelds < 0 || rules.sietePares.maxExposedMelds > 1) {
    errors.push('Siete pares can have at most one exposed meld (its báhay).');
  }

  const amounts: [string, number][] = [
    ['dealer bonus', rules.dealer.bonus],
    ['dealer streak bonus', rules.dealer.streakBonus],
    ['per-flower bonus', rules.scoring.perFlower],
    ['minimum hand value', rules.scoring.minHandValue],
    ['jai alai bonus', rules.jaiAlai.potValue],
    ...(Object.entries(rules.scoring.table.ambitions) as [AmbitionId, { value: number }][]).map(
      ([id, e]) => [`ambition ${id}`, e.value] as [string, number],
    ),
    ...(Object.entries(rules.scoring.table.instants) as [InstantId, { value: number }][]).map(
      ([id, e]) => [`instant ${id}`, e.value] as [string, number],
    ),
  ];
  for (const [label, v] of amounts) {
    if (!Number.isInteger(v) || v < 0) errors.push(`The ${label} must be a whole, non-negative number of quarter-units.`);
  }
  if (rules.scoring.cap !== null && (!Number.isInteger(rules.scoring.cap) || rules.scoring.cap < 1)) {
    errors.push('The payout cap must be a positive whole number of quarter-units, or none.');
  }
  if (!rules.scoring.table.ambitions.base.enabled) warnings.push('The base win payout is switched off.');

  // Minimum hand vs cap and the dealer-on-draw rule (QA-27, found by the rule-combination simulation).
  const min = rules.scoring.minHandValue;
  if (min > 0 && rules.scoring.cap !== null && rules.scoring.cap < min) {
    errors.push('The minimum hand is above the payout cap, so no hand could ever win.');
  }
  const plainWin = rules.scoring.table.ambitions.base.enabled ? rules.scoring.table.ambitions.base.value : 0;
  if (min > plainWin && rules.dealer.retainOnDraw) {
    warnings.push(LONG_GAME_WARNING);
  }

  if (rules.scoring.table.instants.thirteenFlowers.enabled && tiles.flowerCount < 13) {
    warnings.push(`Thirteen flowers can never happen with only ${tiles.flowerCount} flower tiles.`);
  }
  if (rules.scoring.table.ambitions.international.enabled && !rules.sietePares.enabled) {
    warnings.push('"International" pays only on siete pares, which is switched off.');
  }
  if (rules.scoring.table.ambitions.noJoker.enabled && !rules.joker.enabled) {
    warnings.push('The no-joker bonus would pay on every win because jokers are off.');
  }
  return { errors, warnings };
}
