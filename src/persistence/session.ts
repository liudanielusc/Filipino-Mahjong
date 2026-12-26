// A game session = the match plus everything needed to continue it exactly: the AI levels, the
// game speed and the AI's random-number state. Saved after every action, so closing the app at
// any moment (even mid-claim) and reopening resumes the same position.

import type { Difficulty } from '../ai';
import { createMatch, type MatchState } from '../engine/match';
import { type RngState, createRng } from '../engine/rng';
import type { RulesConfig } from '../rules/schema';
import { SaveError, deserializeMatch, serializeMatch } from './save';
import { type KeyValueStore, STORAGE_KEYS } from './storage';
import { checkMatchIntegrity } from './integrity';

export type Speed = 'slow' | 'normal' | 'fast';
export type Levels = [Difficulty, Difficulty, Difficulty, Difficulty];

export interface GameSession {
  match: MatchState;
  levels: Levels;
  speed: Speed;
  aiRng: RngState;
  startedAt: string;
  /** E2E scenario sessions: never saved and never counted in statistics. */
  scripted?: boolean;
}

export const SESSION_FORMAT = 'pinoy-mahjong-session';
export const SESSION_VERSION = 1;

export function createSession(rules: RulesConfig, seed: string, levels: Levels, speed: Speed, now = new Date()): GameSession {
  return { match: createMatch(rules, seed), levels, speed, aiRng: createRng(`${seed}-ai`).state(), startedAt: now.toISOString() };
}

export function serializeSession(s: GameSession): string {
  const { match, ...rest } = s;
  return JSON.stringify({ format: SESSION_FORMAT, version: SESSION_VERSION, ...rest, match: JSON.parse(serializeMatch(match)) });
}

export function deserializeSession(json: string): GameSession {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(json) as Record<string, unknown>;
  } catch {
    throw new SaveError('The saved game is not valid JSON.');
  }
  if (raw.format !== SESSION_FORMAT) throw new SaveError('This is not a saved game from this app.');
  if (typeof raw.version !== 'number' || raw.version > SESSION_VERSION) throw new SaveError('This game was saved by a newer version of the app.');
  const match = deserializeMatch(JSON.stringify(raw.match));
  checkMatchIntegrity(match);
  const levels = raw.levels as Levels;
  const levelOk = (l: unknown) => l === 'easy' || l === 'medium' || l === 'hard';
  if (!Array.isArray(levels) || levels.length !== 4 || !levels.every(levelOk)) throw new SaveError('The saved AI levels are invalid.');
  const aiRng = raw.aiRng as RngState;
  if (!Array.isArray(aiRng) || aiRng.length !== 4 || !aiRng.every((n) => Number.isInteger(n))) throw new SaveError('The saved AI state is invalid.');
  const speed = (['slow', 'normal', 'fast'] as const).includes(raw.speed as Speed) ? (raw.speed as Speed) : 'normal';
  return { match, levels, speed, aiRng, startedAt: String(raw.startedAt ?? '') };
}

export function saveSession(store: KeyValueStore, s: GameSession): void {
  store.set(STORAGE_KEYS.session, serializeSession(s));
}

/** The saved game, or null if there is none or it cannot be read (a broken save is discarded). */
export function loadSession(store: KeyValueStore): GameSession | null {
  const json = store.get(STORAGE_KEYS.session);
  if (!json) return null;
  try {
    const s = deserializeSession(json);
    return s.match.phase === 'matchOver' ? null : s;
  } catch {
    store.remove(STORAGE_KEYS.session);
    return null;
  }
}

export function clearSession(store: KeyValueStore): void {
  store.remove(STORAGE_KEYS.session);
}
