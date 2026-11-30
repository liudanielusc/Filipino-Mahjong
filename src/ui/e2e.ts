// Test hooks, compiled in only for development and end-to-end builds (VITE_E2E=1).
//   ?seed=…        fixes the deal of new games (App.tsx)
//   ?safe=t,r,b,l  simulates iPhone safe-area insets in px (desktop browsers report 0)
//   ?scenario=…    starts the table in an exact position, so E2E journeys are deterministic
// Production builds never read these parameters.

import { createMatch } from '../engine/match';
import type { Seat } from '../engine/seating';
import type { GameSession, Levels } from '../persistence/session';
import { createRng } from '../engine/rng';
import { customizeRules } from '../rules/merge';
import { CLASSIC_NO_JOKER, PINOY_STANDARD } from '../rules/presets';
import type { RulesConfig } from '../rules/schema';
import { type SceneScript, buildScene, tileOf } from '../tutorial/scene';

export const E2E_ENABLED = import.meta.env.DEV || import.meta.env.VITE_E2E === '1';

function param(name: string): string | null {
  if (!E2E_ENABLED) return null;
  try {
    return new URLSearchParams(window.location.search).get(name);
  } catch {
    return null;
  }
}

export function applySafeAreaOverride(): void {
  const v = param('safe');
  if (!v) return;
  const [t, r, b, l] = v.split(',').map((x) => `${Number(x) || 0}px`);
  const root = document.documentElement.style;
  root.setProperty('--safe-t', t!);
  root.setProperty('--safe-r', r!);
  root.setProperty('--safe-b', b!);
  root.setProperty('--safe-l', l!);
}

const quiet: [string, string, string] = ['', '', ''];

const SCENARIOS: Record<string, { rules: RulesConfig; scene: SceneScript }> = {
  // the human holds a complete hand on their turn → Búnot
  selfDraw: { rules: CLASSIC_NO_JOKER, scene: { rules: CLASSIC_NO_JOKER, turn: 0, hands: ['123m 456m 789m 123p 456p 77s', ...quiet] } },
  // Lola Nena discards the human's winning tile → Tódas
  discardWin: {
    rules: CLASSIC_NO_JOKER,
    scene: {
      rules: CLASSIC_NO_JOKER, turn: 1, hands: ['123m 46m 789m 123p 456p 77s', '5m', '', ''],
      then: (s) => ({ type: 'discard', seat: 1, tile: tileOf(s, CLASSIC_NO_JOKER, 1, '5m') }),
    },
  },
  // Ate Joy (left) discards 5 Dots; the human can chow it
  chow: {
    rules: CLASSIC_NO_JOKER,
    scene: {
      rules: CLASSIC_NO_JOKER, turn: 3, hands: ['46p 123m 456m 789m 1s 9s 234s', '', '', '5p'],
      then: (s) => ({ type: 'discard', seat: 3, tile: tileOf(s, CLASSIC_NO_JOKER, 3, '5p') }),
    },
  },
  // Tito Ben (across) discards 7 Dots; the human holds a pair → pung (or kang with three)
  pung: {
    rules: CLASSIC_NO_JOKER,
    scene: {
      rules: CLASSIC_NO_JOKER, turn: 2, hands: ['77p 123m 456m 789m 1s 9s 234s', '', '7p', ''],
      then: (s) => ({ type: 'discard', seat: 2, tile: tileOf(s, CLASSIC_NO_JOKER, 2, '7p') }),
    },
  },
  kang: {
    rules: CLASSIC_NO_JOKER,
    scene: {
      rules: CLASSIC_NO_JOKER, turn: 2, hands: ['777p 123m 456m 789m 9s 234s', '', '7p', ''],
      then: (s) => ({ type: 'discard', seat: 2, tile: tileOf(s, CLASSIC_NO_JOKER, 2, '7p') }),
    },
  },
  // four of a kind in hand → Secret
  secret: { rules: CLASSIC_NO_JOKER, scene: { rules: CLASSIC_NO_JOKER, turn: 0, hands: ['8888s 123m 456m 789m 11p 23p', ...quiet] } },
  // the human holds a joker that cannot be discarded
  joker: { rules: PINOY_STANDARD, scene: { rules: PINOY_STANDARD, turn: 0, jokerKind: '5s', hands: ['123m 456m 789m 13p 77s 9s 2s 4s 5s', ...quiet] } },
  // an opponent holds a complete hand on their turn → AI wins
  aiWin: { rules: CLASSIC_NO_JOKER, scene: { rules: CLASSIC_NO_JOKER, turn: 1, hands: ['1m 2m 4m 7m 9p', '123m 456m 789m 123p 456p 77s', '', ''] } },
};

/** A session in an exact position for E2E tests, or null. */
export function scenarioSession(levels: Levels): GameSession | null {
  const name = param('scenario');
  if (!name) return null;
  if (name === 'exhaust') {
    // human to play with one tile left in the wall: after the discard the next draw ends the hand
    const rules = CLASSIC_NO_JOKER;
    const hand = buildScene({ rules, turn: 0, hands: ['1m 3m 5m 7m 9m 2p 4p 6p 8p 1s 3s 5s 7s 9s 2m 4m 6m', ...quiet] });
    hand.wall.front = hand.wall.back - 0;
    return wrap(rules, hand, levels);
  }
  const sc = SCENARIOS[name];
  if (!sc) return null;
  return wrap(sc.rules, buildScene(sc.scene), levels);
}

function wrap(rules: RulesConfig, hand: GameSession['match']['hand'], levels: Levels): GameSession {
  const r = customizeRules(rules, { match: { length: 'hands', hands: 1 } }, { id: `e2e-${rules.id}`, name: `E2E ${rules.name}` });
  const match = createMatch(r, 'e2e');
  // the scripted hand has no tiles dealt to empty seats, so it bypasses the save integrity check
  // (tile conservation); E2E scenario sessions are never written to storage
  return { match: { ...match, rules: r, hand }, levels, speed: 'fast', aiRng: createRng('e2e-ai').state(), startedAt: new Date().toISOString(), scripted: true };
}

export const SCENARIO_NAMES = [...Object.keys(SCENARIOS), 'exhaust'];
export type { Seat };
