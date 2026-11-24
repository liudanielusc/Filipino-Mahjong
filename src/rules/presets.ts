// Shipped presets (docs/RULES.md §10). Pinoy Standard is the default and spells out every key;
// the other presets are sparse overrides of it, so the differences are easy to read.

import { customizeRules, deepFreeze } from './merge';
import { CLASSIC_FAMILY } from './scoringTables';
import { RULES_SCHEMA_VERSION, type RulesConfig } from './schema';

const pinoyStandard: RulesConfig = {
  schemaVersion: RULES_SCHEMA_VERSION,
  id: 'pinoyStandard',
  name: 'Pinoy Standard',
  description:
    'Filipino Mahjong as commonly played: 16-tile hands, winds and dragons count as flowers, a flipped joker, and Classic Family payouts.',
  tiles: { honors: 'flower', includeFlowers: true, includeSeasons: true },
  setup: { firstDealer: 'dice', forbidOwnWall: true },
  wall: { reservedTiles: 0 },
  joker: {
    enabled: true,
    liveCopies: 3,
    revealTiming: 'afterFlowers',
    flippedFlowersToDealer: true,
    substitutes: 'suited',
    indicatorKinds: 'suited',
    allowInClaims: false,
    allowInExposedMelds: false,
    allowInSecretKang: false,
    allowInDiscardWin: true,
    allowInSietePares: true,
    discard: 'forbidden',
    voidsWaitBonuses: true,
    exchange: 'none',
  },
  claims: { multipleWin: 'headBump' },
  kang: { addFromDiscard: false, robAdded: true, claimedPaidBy: 'all', declarationOptional: true },
  sietePares: { enabled: true, setType: 'any', quadAsTwoPairs: 'concealedUndeclared', maxExposedMelds: 1 },
  dealer: { retainOnWin: true, retainOnDraw: true, rotation: 'counterclockwise', bonus: 0, streakBonus: 0 },
  match: { length: 'east', hands: 8 },
  jaiAlai: { sidePot: false, target: 5, markersPerWin: 1, markersPerBunot: 1, markersPerAmbition: 0, carryOver: true, potValue: 4 },
  scoring: {
    table: CLASSIC_FAMILY,
    discardWinDiscarderMultiplier: 2,
    discardWinOthersMultiplier: 1,
    selfDrawMultiplier: 2,
    doublesRule: false,
    cap: null,
    minHandValue: 0,
    perFlower: 0,
    quickWin: { maxTableDiscards: 4 },
    allUpSecretBreaks: true,
    noFlowersAtWinRequiresNeverDrawn: true,
  },
  visayan: { beauty: false, news: false },
};

export const PINOY_STANDARD: RulesConfig = deepFreeze(pinoyStandard);

export const CLASSIC_NO_JOKER: RulesConfig = deepFreeze(
  customizeRules(PINOY_STANDARD, { joker: { enabled: false } }, {
    id: 'classicNoJoker',
    name: 'Classic (no joker)',
    description: 'The base game without wild tiles, as in the classic family write-ups.',
  }),
);

export const VISAYAN: RulesConfig = deepFreeze(
  customizeRules(
    PINOY_STANDARD,
    {
      tiles: { honors: 'playable' },
      // Visayan tables that play a joker let it stand for winds and dragons too.
      joker: { substitutes: 'playable', indicatorKinds: 'playable' },
      visayan: { beauty: true, news: true },
      // Only 8 bonus tiles, so 13 flowers cannot happen.
      scoring: { table: { instants: { thirteenFlowers: { enabled: false } } } },
    },
    {
      id: 'visayan',
      name: 'Visayan (Bisaya)',
      description:
        'Winds and dragons stay in the hand for pairs, pungs and kangs. Only the 8 flowers and seasons are bonus tiles. Adds Beauty and NEWS.',
    },
  ),
);

export const PRESETS: readonly RulesConfig[] = [PINOY_STANDARD, CLASSIC_NO_JOKER, VISAYAN];
export const DEFAULT_PRESET_ID = PINOY_STANDARD.id;

export function getPreset(id: string): RulesConfig | undefined {
  return PRESETS.find((p) => p.id === id);
}
