import { describe, expect, it } from 'vitest';
import { legalActions } from '../../src/engine/hand';
import { createRng } from '../../src/engine/rng';
import { CLASSIC_NO_JOKER, PINOY_STANDARD, PRESETS, VISAYAN } from '../../src/rules/presets';
import { LONG_GAME_WARNING, validateRules } from '../../src/rules/validate';
import { customizeRules } from '../../src/rules/merge';
import { defaultsFor, deleteCustomPreset, findRules, loadCustomPresets, newCustomId, saveCustomPreset } from '../../src/persistence/presets';
import { type GameSession, clearSession, createSession, deserializeSession, loadSession, saveSession, serializeSession } from '../../src/persistence/session';
import { DEFAULT_SETTINGS, loadLastSetup, loadSettings, saveLastSetup, saveSettings } from '../../src/persistence/settings';
import { STORAGE_KEYS, memoryStore } from '../../src/persistence/storage';
import { HUMAN, applyAi, applyHuman, nextAiSeat, nextHand } from '../../src/ui/game/driver';
import { FIELDS } from '../../src/ui/setup/fields';
import { heuristicChoice } from '../helpers/bots';

/** Advance until the human must answer a claim window (or a step limit). */
function untilHumanClaim(s: GameSession, rng = createRng('human')): GameSession {
  for (let i = 0; i < 5000; i++) {
    const m = s.match;
    if (m.phase === 'handOver') {
      s = nextHand(s);
      continue;
    }
    if (m.phase === 'matchOver') throw new Error('match ended before a human claim window');
    const ai = nextAiSeat(s);
    if (ai !== null) {
      s = applyAi(s, ai);
      continue;
    }
    if (m.hand.step === 'claims' && legalActions(m.hand, m.rules, HUMAN).length > 0) return s;
    s = applyHuman(s, heuristicChoice(m.hand, m.rules, HUMAN, rng));
  }
  throw new Error('no human claim window');
}

/** Play `n` more steps deterministically (human = first legal action). */
function play(s: GameSession, n: number): GameSession {
  for (let i = 0; i < n && s.match.phase !== 'matchOver'; i++) {
    if (s.match.phase === 'handOver') s = nextHand(s);
    else {
      const ai = nextAiSeat(s);
      s = ai !== null ? applyAi(s, ai) : applyHuman(s, legalActions(s.match.hand, s.match.rules, HUMAN)[0]!);
    }
  }
  return s;
}

describe('save and resume', () => {
  it('a session saved mid-claim-window restores exactly and plays on identically', () => {
    const s = untilHumanClaim(createSession(PINOY_STANDARD, 'resume-claim', ['medium', 'hard', 'easy', 'medium'], 'normal'));
    expect(s.match.hand.step).toBe('claims');
    const restored = deserializeSession(serializeSession(s));
    expect(restored).toEqual(s);
    expect(legalActions(restored.match.hand, restored.match.rules, HUMAN)).toEqual(legalActions(s.match.hand, s.match.rules, HUMAN));
    expect(play(restored, 200)).toEqual(play(s, 200));
  });

  it('stores to and loads from a key-value store; finished matches are not offered', () => {
    const store = memoryStore();
    expect(loadSession(store)).toBeNull();
    const s = createSession(CLASSIC_NO_JOKER, 'store', ['medium', 'easy', 'easy', 'easy'], 'fast');
    saveSession(store, s);
    expect(loadSession(store)).toEqual(s);
    saveSession(store, { ...s, match: { ...s.match, phase: 'matchOver' } });
    expect(loadSession(store)).toBeNull();
    clearSession(store);
    expect(store.get(STORAGE_KEYS.session)).toBeNull();
  });

  it('discards a corrupt save instead of crashing', () => {
    const store = memoryStore({ [STORAGE_KEYS.session]: '{"format":"pinoy-mahjong-session","version":1,"match":{}}' });
    expect(loadSession(store)).toBeNull();
    expect(store.get(STORAGE_KEYS.session)).toBeNull();
    expect(() => deserializeSession('{"format":"pinoy-mahjong-session","version":9}')).toThrow(/newer version/);
    expect(() => deserializeSession('nope')).toThrow();
  });
});

describe('custom presets', () => {
  it('save, list, edit and delete', () => {
    const store = memoryStore();
    const mine = customizeRules(PINOY_STANDARD, { joker: { liveCopies: 4 } }, { id: newCustomId('Tita Rules', 1), name: 'Tita Rules' });
    expect(saveCustomPreset(store, mine, PINOY_STANDARD.id).map((p) => p.rules.name)).toEqual(['Tita Rules']);
    expect(findRules(store, mine.id)?.joker.liveCopies).toBe(4);
    const edited = customizeRules(mine, { match: { length: 'full' } });
    saveCustomPreset(store, edited, PINOY_STANDARD.id);
    expect(loadCustomPresets(store)).toHaveLength(1);
    expect(loadCustomPresets(store)[0]!.rules.match.length).toBe('full');
    expect(deleteCustomPreset(store, mine.id)).toEqual([]);
  });

  it('refuses invalid rules, empty names and built-in ids', () => {
    const store = memoryStore();
    expect(() => saveCustomPreset(store, PINOY_STANDARD, PINOY_STANDARD.id)).toThrow(/Built-in/);
    const bad = customizeRules(PINOY_STANDARD, { joker: { exchange: 'onOwnTurn' } }, { id: 'custom-bad', name: 'Bad' });
    expect(() => saveCustomPreset(store, bad, PINOY_STANDARD.id)).toThrow(/exchange/);
    expect(() => saveCustomPreset(store, { ...PINOY_STANDARD, id: 'custom-x', name: '  ' }, PINOY_STANDARD.id)).toThrow(/name/);
  });

  it('skips corrupted entries; restore defaults returns a fresh built-in copy', () => {
    const store = memoryStore({ [STORAGE_KEYS.presets]: JSON.stringify([{ rules: { id: 'x' } }, 'junk']) });
    expect(loadCustomPresets(store)).toEqual([]);
    const d = defaultsFor('visayan');
    expect(d).toEqual(VISAYAN);
    expect(d).not.toBe(VISAYAN);
  });
});

describe('settings', () => {
  it('round-trips and falls back to defaults', () => {
    const store = memoryStore({ [STORAGE_KEYS.settings]: '{bad' });
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
    saveSettings(store, { sound: false, animation: 'reduced', speed: 'fast' });
    expect(loadSettings(store)).toEqual({ sound: false, animation: 'reduced', speed: 'fast' });
    expect(loadLastSetup(store)).toBeNull();
    saveLastSetup(store, { presetId: 'visayan', levels: ['medium', 'hard', 'hard', 'easy'] });
    expect(loadLastSetup(store)?.presetId).toBe('visayan');
  });
});

describe('setup fields', () => {
  it('every visible option round-trips and keeps every preset valid', () => {
    for (const preset of PRESETS) {
      for (const f of FIELDS) {
        if (f.visible && !f.visible(preset)) continue;
        const values = f.kind === 'bool' ? [true, false] : f.options!.map((o) => o.value);
        for (const v of values) {
          const next = f.set(preset, v);
          expect(f.get(next), `${preset.id} ${f.id}=${v}`).toEqual(v);
          expect(validateRules(next).errors, `${preset.id} ${f.id}=${v}`).toEqual([]);
        }
      }
    }
  });

  it('QA-27: an unwinnable minimum is an error; a long-game minimum is a warning', () => {
    const minimum = FIELDS.find((f) => f.id === 'scoring.minHandValue')!;
    const withMin = minimum.set(PINOY_STANDARD, '8');
    expect(validateRules(withMin).warnings).toContain(LONG_GAME_WARNING);
    expect(validateRules({ ...withMin, dealer: { ...withMin.dealer, retainOnDraw: false } }).warnings).not.toContain(LONG_GAME_WARNING);
    expect(validateRules(minimum.set(PINOY_STANDARD, '4')).warnings).not.toContain(LONG_GAME_WARNING); // a plain win is 4 q
    const capped = { ...withMin, scoring: { ...withMin.scoring, cap: 6 } };
    expect(validateRules(capped).errors).toContain('The minimum hand is above the payout cap, so no hand could ever win.');
  });

  it('switching honors back to flowers clears Visayan-only rules', () => {
    const honors = FIELDS.find((f) => f.id === 'tiles.honors')!;
    const r = honors.set(VISAYAN, 'flower');
    expect(r.visayan).toEqual({ beauty: false, news: false });
    expect(r.joker.substitutes).toBe('suited');
    expect(validateRules(r)).toEqual({ errors: [], warnings: [] });
  });
});
