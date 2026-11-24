// RulesConfig: the single description of a Filipino Mahjong ruleset.
// The engine, solver, scorer, AI and rule guides all read this object; none of them hard-code a
// house rule. Keys map 1:1 to docs/RULES.md (§9 ambiguity register keys are noted inline).
// All money-like values are integer quarter-units ("q"): 4 q = 1 unit, so ¼ payouts stay exact.

export const RULES_SCHEMA_VERSION = 1;

export type SeatIndex = 0 | 1 | 2 | 3;

export type AmbitionId =
  | 'base'
  | 'escalera'
  | 'sietePares'
  | 'international' // siete pares whose báhay is a pung
  | 'fullFlush'
  | 'bisaklat'
  | 'quickWin'
  | 'allChow'
  | 'allPung'
  | 'allUp'
  | 'allDown'
  | 'single'
  | 'backToBack'
  | 'paningit'
  | 'edge'
  | 'hardest'
  | 'noFlowersAtWin'
  | 'noJoker';

export type InstantId =
  | 'kang'
  | 'secret'
  | 'sagasa'
  | 'thirteenFlowers'
  | 'noFlowersAtDeal'
  | 'oneFlowerAtDeal'
  | 'beauty'
  | 'news';

export interface PayoutEntry {
  enabled: boolean;
  value: number; // q
  /** Flat amounts are added after the tódas/búnot multipliers instead of before. */
  flat?: boolean;
}

export interface ScoringTable {
  id: string;
  name: string;
  source: string;
  ambitions: Record<AmbitionId, PayoutEntry>;
  instants: Record<InstantId, PayoutEntry>;
}

export type MatchLength = 'east' | 'eastSouth' | 'full' | 'hands' | 'jaiAlai';

export interface RulesConfig {
  schemaVersion: number;
  id: string;
  name: string;
  description: string;

  tiles: {
    /** 'flower' = Filipino standard (winds and dragons are bonus tiles). 'playable' = Visayan. */
    honors: 'flower' | 'playable';
    includeFlowers: boolean; // 4 flower tiles 梅蘭竹菊
    includeSeasons: boolean; // 4 season tiles 春夏秋冬
  };

  setup: {
    firstDealer: 'dice' | 'windDraw' | SeatIndex;
    /** The máno may not break their own wall; the count moves on to the next wall. */
    forbidOwnWall: boolean;
  };

  wall: {
    /** Tiles at the end of the wall that are never drawn (0 = play to the last tile). */
    reservedTiles: number;
  };

  joker: {
    enabled: boolean; // A1
    liveCopies: 3 | 4; // A2: 3 = the face-up indicator stays out of play
    revealTiming: 'afterFlowers' | 'beforeFlowers'; // A6
    /** Flowers flipped while looking for the indicator go to the máno. */
    flippedFlowersToDealer: boolean;
    /** Which tile kinds a joker may stand for. */
    substitutes: 'suited' | 'playable';
    /** Which kinds can become the joker when flipped; others are skipped. */
    indicatorKinds: 'suited' | 'playable';
    allowInClaims: boolean; // using a joker to call chow/pung/kang
    allowInExposedMelds: boolean;
    allowInSecretKang: boolean;
    allowInDiscardWin: boolean; // A4
    allowInSietePares: boolean;
    discard: 'forbidden' | 'allowedDead' | 'allowed'; // A3
    voidsWaitBonuses: boolean; // A5
    /** American-style swap of a natural tile for an exposed joker. Requires allowInExposedMelds. */
    exchange: 'none' | 'onOwnTurn';
  };

  claims: {
    multipleWin: 'headBump' | 'all'; // A21
  };

  kang: {
    addFromDiscard: boolean; // A10: sagása using a discarded tile
    robAdded: boolean; // A11: rob a sagása
    claimedPaidBy: 'all' | 'discarder'; // A12
    /** Secrets/sagása are optional to declare; when false they must be declared at once. */
    declarationOptional: boolean;
  };

  sietePares: {
    enabled: boolean;
    setType: 'any' | 'pung'; // A8
    quadAsTwoPairs: 'concealedUndeclared' | 'never'; // A9
    maxExposedMelds: number;
  };

  dealer: {
    retainOnWin: boolean;
    retainOnDraw: boolean; // A13
    rotation: 'counterclockwise' | 'winnerDeals'; // A14
    bonus: number; // q added to the hand value when the máno is involved; A22
    streakBonus: number; // q per streak hand; A22
  };

  match: {
    length: MatchLength; // A15
    hands: number; // used when length === 'hands'
  };

  jaiAlai: {
    /** Run the side pot alongside any other match length (always on for length 'jaiAlai'). */
    sidePot: boolean;
    target: number;
    markersPerWin: number;
    markersPerBunot: number;
    markersPerAmbition: number;
    carryOver: boolean;
    potValue: number; // q each other player pays the pot winner
  };

  scoring: {
    table: ScoringTable;
    discardWinDiscarderMultiplier: number; // tódas: discarder pays this × H
    discardWinOthersMultiplier: number; // tódas: the other two pay this × H
    selfDrawMultiplier: number; // búnot: each pays this × H
    doublesRule: boolean; // doubles at the break double every payment that hand
    cap: number | null; // max hand value in q, null = none
    minHandValue: number; // q, 0 = no minimum
    perFlower: number; // q per flower held by the winner
    quickWin: { maxTableDiscards: number }; // A16
    allUpSecretBreaks: boolean; // A17
    noFlowersAtWinRequiresNeverDrawn: boolean; // A18
  };

  visayan: {
    beauty: boolean; // one of each dragon, first go-around only
    news: boolean; // one of each wind, first go-around only (takes a gift)
  };
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends readonly (infer _U)[] ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K];
};
