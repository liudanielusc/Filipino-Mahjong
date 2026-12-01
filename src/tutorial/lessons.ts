// The tutorial: 16 short lessons following docs/RULES.md. Lessons with a `task` put the player in
// a scripted position; the task is done when they take the expected (engine-legal) action.

import type { Action, HandState } from '../engine/hand';
import { parseKinds } from '../engine/notation';
import { CLASSIC_NO_JOKER, PINOY_STANDARD } from '../rules/presets';
import type { RulesConfig } from '../rules/schema';
import { buildTileSet } from '../rules/tileset';
import { type SceneScript, buildScene, tileOf } from './scene';

export interface Task {
  prompt: string;
  rules: RulesConfig;
  scene: () => HandState;
  /** True when the action is the one the lesson asks for. */
  accept: (a: Action, s: HandState) => boolean;
  /** Shown after a legal but different action. */
  hint: string;
  success: string;
}

export interface Lesson {
  id: string;
  title: string;
  body: string[];
  /** Tiles to show as an illustration, in notation, one row per string. */
  demo?: string[];
  demoJokerKind?: string;
  task?: Task;
}

const kindIs = (rules: RulesConfig, code: string) => (a: Action) =>
  a.type === 'discard' && buildTileSet(rules).kindOf[a.tile] === parseKinds(code)[0];

const scene = (script: SceneScript) => () => buildScene(script);

export const LESSONS: Lesson[] = [
  {
    id: 'table',
    title: 'The table',
    body: [
      'Four players sit around the table. You are at the bottom.',
      'Play runs counter-clockwise, so the player on your right goes after you and the player on your left goes before you.',
      'Everyone is racing to complete a hand of 17 tiles.',
    ],
  },
  {
    id: 'mano',
    title: 'The máno (dealer)',
    body: [
      'The dealer is called the máno. The first máno is chosen by dice.',
      'The máno starts with 17 tiles and discards first; everyone else starts with 16.',
      'The máno keeps the deal for as long as they keep winning.',
    ],
  },
  {
    id: 'winds',
    title: 'Winds',
    body: [
      'Each seat has a wind for the hand: the máno is East, then South, West and North in turn order. Your wind changes as the deal moves.',
      'The prevailing (round) wind starts at East and moves on after every player has been máno once.',
      'In Filipino Mahjong the winds track the deal and the length of the game. They do not score.',
    ],
  },
  {
    id: 'tiles',
    title: 'The tiles',
    body: [
      'Only the three suits are played: characters, dots and bamboo, 1 to 9, four of each. That is 108 tiles.',
      'Winds, dragons, flowers and seasons are all "flowers" in Filipino Mahjong: 36 bonus tiles.',
    ],
    demo: ['123456789m', '123456789p', '123456789s', '1234567z 1234f'],
  },
  {
    id: 'deal',
    title: 'Dealing and flowers',
    body: [
      'Each player gets 16 tiles (the máno 17). Flowers are set aside face up and replaced from the far end of the wall, the "flower wall".',
      'A flower drawn during play is replaced the same way.',
      'Having no flowers at all after the deal (sin flores) is paid straight away. So is collecting 13 flowers (trece flores).',
    ],
  },
  {
    id: 'turns',
    title: 'Turn order and drawing',
    body: [
      'On your turn you draw a tile from the wall, then discard one, keeping 16 tiles in hand.',
      'Instead of drawing, you may take the tile just discarded if it completes a set (or your win). More on that in the next lessons.',
    ],
  },
  {
    id: 'discard',
    title: 'Discarding',
    body: ['Throw away the tile that helps you least. Tap a tile to pick it up, then tap it again to discard.'],
    task: {
      prompt: 'Your hand is almost complete. Discard the tile that does not fit.',
      rules: CLASSIC_NO_JOKER,
      scene: scene({ rules: CLASSIC_NO_JOKER, turn: 0, hands: ['123m 456m 789m 123p 45p 77s 9s', '', '', ''] }),
      accept: kindIs(CLASSIC_NO_JOKER, '9s'),
      hint: 'That tile is part of a set or a near-set. Look for the lone 9 Bamboo.',
      success: 'Right: the 9 Bamboo had no partner. Now you only need a 3 or 6 Dots.',
    },
  },
  {
    id: 'chow',
    title: 'Chow (a run)',
    body: [
      'A chow is three tiles in a row in one suit, like 4-5-6 Dots.',
      'You can only chow the tile discarded by the player on your left, right before your turn.',
    ],
    task: {
      prompt: 'Ate Joy (on your left) discarded the 5 Dots. You hold 4 and 6 Dots. Chow it.',
      rules: CLASSIC_NO_JOKER,
      scene: scene({
        rules: CLASSIC_NO_JOKER,
        turn: 3,
        hands: ['46p 123m 456m 789m 1s 9s 234s', '', '', '5p'],
        then: (s) => ({ type: 'discard', seat: 3, tile: tileOf(s, CLASSIC_NO_JOKER, 3, '5p') }),
      }),
      accept: (a) => a.type === 'chow',
      hint: 'Use the Chow button to take the 5 Dots.',
      success: 'Chow! The run is laid face up, and now you discard.',
    },
  },
  {
    id: 'pung',
    title: 'Pung (three of a kind)',
    body: [
      'A pung is three identical tiles. You can pung a discard from any player if you hold the other two.',
      'A pung jumps the turn order: anyone in between loses their turn.',
    ],
    task: {
      prompt: 'Tito Ben (across) discarded the 7 Dots. You hold a pair of 7 Dots. Pung it.',
      rules: CLASSIC_NO_JOKER,
      scene: scene({
        rules: CLASSIC_NO_JOKER,
        turn: 2,
        hands: ['77p 123m 456m 789m 1s 9s 234s', '', '7p', ''],
        then: (s) => ({ type: 'discard', seat: 2, tile: tileOf(s, CLASSIC_NO_JOKER, 2, '7p') }),
      }),
      accept: (a) => a.type === 'pung',
      hint: 'Use the Pung button.',
      success: 'Pung! Even though it was not your turn, you jump in.',
    },
  },
  {
    id: 'kang',
    title: 'Kang, secret and sagása',
    body: [
      'Four of a kind is a kang. Claiming the fourth from a discard is a kang; four you drew yourself is a "secret", laid face down; adding a drawn fourth tile to your own pung is a "sagása".',
      'Each takes an extra "gift" tile from the flower wall, and each is paid on the spot by the other players.',
    ],
    task: {
      prompt: 'You hold four 8 Bamboo. Declare the secret.',
      rules: CLASSIC_NO_JOKER,
      scene: scene({ rules: CLASSIC_NO_JOKER, turn: 0, hands: ['8888s 123m 456m 789m 11p 23p', '', '', ''] }),
      accept: (a) => a.type === 'secret',
      hint: 'Use the Secret button.',
      success: 'Secret! Everyone pays you now, and you draw a gift tile.',
    },
  },
  {
    id: 'jokers',
    title: 'Jokers',
    body: [
      'After the deal, a tile is turned up from the flower wall. That tile is wild for the hand: here the 5 Bamboo. Jokers wear a gold "J".',
      'A joker can stand for any suited tile in your hand when you complete it, but you cannot use one to claim a discard, and you cannot discard it.',
    ],
    demo: ['5s'],
    demoJokerKind: '5s',
    task: {
      prompt: 'Your joker (5 Bamboo) fills the gap between 4 and 6 Dots. Your hand is complete: declare búnot.',
      rules: PINOY_STANDARD,
      scene: scene({ rules: PINOY_STANDARD, turn: 0, jokerKind: '5s', hands: ['123m 456m 789m 123p 4p 6p 77s 5s', '', '', ''] }),
      accept: (a) => a.type === 'selfDrawWin',
      hint: 'The hand is already complete. Look for the win button.',
      success: 'Búnot! A self-drawn win: every player pays you double.',
    },
  },
  {
    id: 'winning',
    title: 'Winning hands',
    body: [
      'A winning hand is five sets (chows, pungs or kangs) plus a pair, the "eye": 17 tiles.',
      'Or siete pares: seven pairs plus one set.',
      'You may claim any player\'s discard to win, even for the pair. That is "tódas".',
    ],
    task: {
      prompt: 'Lola Nena discarded the 5 Characters, the tile you were waiting for. Claim it.',
      rules: CLASSIC_NO_JOKER,
      scene: scene({
        rules: CLASSIC_NO_JOKER,
        turn: 1,
        hands: ['123m 46m 789m 123p 456p 77s', '5m', '', ''],
        then: (s) => ({ type: 'discard', seat: 1, tile: tileOf(s, CLASSIC_NO_JOKER, 1, '5m') }),
      }),
      accept: (a) => a.type === 'claimWin',
      hint: 'You can win with this tile. Look for Tódas!',
      success: 'Tódas! The discarder pays double; the others pay single.',
    },
  },
  {
    id: 'scoring',
    title: 'Scoring',
    body: [
      'A win is worth 1 unit, plus "ambitions": escalera (1-9 in a suit), siete pares, a one-suit flush, all chows, all pungs, a concealed hand, a quick win, and more.',
      'Tódas: the discarder pays double the hand value, the other two pay it once. Búnot: everyone pays double.',
      'Kangs, secrets, sagása and flower bonuses are paid the moment they happen. The full table is under Rules.',
    ],
  },
  {
    id: 'rotation',
    title: 'Passing the deal',
    body: [
      'If the máno wins, or the wall runs out, the máno deals again and their streak grows.',
      'If anyone else wins, the deal passes to the right.',
    ],
  },
  {
    id: 'progression',
    title: 'How long a game lasts',
    body: [
      'A round ends when every player has been máno once. The default game is one round (East); you can choose two or four rounds, a set number of hands, or jai alai: the first player to collect a number of win markers takes the bonus.',
      'Every table plays a little differently, so the setup screen lets you change almost every rule.',
    ],
  },
  {
    id: 'ready',
    title: 'Ready to play',
    body: ['That is everything you need. The Rules button at the table shows the exact rules of your game at any time, without leaving it.'],
  },
];
