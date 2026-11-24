// App settings (not rules): sound, animation, game speed, and the last setup used.

import type { Levels, Speed } from './session';
import { type KeyValueStore, STORAGE_KEYS } from './storage';

export interface Settings {
  sound: boolean;
  animation: 'full' | 'reduced';
  speed: Speed;
}

export const DEFAULT_SETTINGS: Settings = { sound: true, animation: 'full', speed: 'normal' };

export function loadSettings(store: KeyValueStore): Settings {
  try {
    const raw = JSON.parse(store.get(STORAGE_KEYS.settings) ?? '{}') as Partial<Settings>;
    return {
      sound: typeof raw.sound === 'boolean' ? raw.sound : DEFAULT_SETTINGS.sound,
      animation: raw.animation === 'reduced' ? 'reduced' : 'full',
      speed: raw.speed === 'slow' || raw.speed === 'fast' ? raw.speed : 'normal',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(store: KeyValueStore, s: Settings): void {
  store.set(STORAGE_KEYS.settings, JSON.stringify(s));
}

export interface LastSetup {
  presetId: string;
  levels: Levels;
}

export function loadLastSetup(store: KeyValueStore): LastSetup | null {
  try {
    const raw = JSON.parse(store.get(STORAGE_KEYS.lastSetup) ?? 'null') as LastSetup | null;
    if (!raw || typeof raw.presetId !== 'string' || !Array.isArray(raw.levels) || raw.levels.length !== 4) return null;
    return raw;
  } catch {
    return null;
  }
}

export function saveLastSetup(store: KeyValueStore, s: LastSetup): void {
  store.set(STORAGE_KEYS.lastSetup, JSON.stringify(s));
}
