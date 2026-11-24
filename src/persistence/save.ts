// Save files: a versioned JSON snapshot of the MatchState. The storage adapter (Capacitor
// Preferences on iOS, localStorage on the web) arrives with the game lifecycle in Phase 7.

import { MATCH_STATE_VERSION, type MatchState } from '../engine/match';
import { validateRules } from '../rules/validate';

export const SAVE_FORMAT = 'pinoy-mahjong-save';

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: number;
  savedAt: string;
  match: MatchState;
}

type Migration = (save: SaveFile) => SaveFile;
/** migrations[v] upgrades a version-v save to v + 1. */
const migrations: Record<number, Migration> = {};

export function serializeMatch(match: MatchState, now: Date = new Date()): string {
  const save: SaveFile = { format: SAVE_FORMAT, version: MATCH_STATE_VERSION, savedAt: now.toISOString(), match };
  return JSON.stringify(save);
}

export class SaveError extends Error {
  override name = 'SaveError';
}

export function deserializeMatch(json: string): MatchState {
  let save: SaveFile;
  try {
    save = JSON.parse(json) as SaveFile;
  } catch {
    throw new SaveError('The save file is not valid JSON.');
  }
  if (save?.format !== SAVE_FORMAT || typeof save.version !== 'number') throw new SaveError('This is not a Pinoy Mahjong save file.');
  if (save.version > MATCH_STATE_VERSION) throw new SaveError('This save was made by a newer version of the app.');
  while (save.version < MATCH_STATE_VERSION) {
    const migrate = migrations[save.version];
    if (!migrate) throw new SaveError(`No migration from save version ${save.version}.`);
    save = migrate(save);
  }
  const { errors } = validateRules(save.match.rules);
  if (errors.length) throw new SaveError(`The saved rules are not valid: ${errors.join(' ')}`);
  return save.match;
}
