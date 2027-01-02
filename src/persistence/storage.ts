// Key-value storage behind one small interface. Web builds use localStorage; the iOS app uses
// Capacitor Preferences (UserDefaults) through the same interface. Every access is guarded: a
// private window or blocked storage must never break the game, it just stops saving.

import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export const STORAGE_KEYS = {
  session: 'pinoy-mahjong.session.v1',
  presets: 'pinoy-mahjong.presets.v1',
  settings: 'pinoy-mahjong.settings.v1',
  lastSetup: 'pinoy-mahjong.lastSetup.v1',
  stats: 'pinoy-mahjong.stats.v1',
  practice: 'pinoy-mahjong.practice.v1',
  table: 'pinoy-mahjong.table.v1',
  room: 'pinoy-mahjong.room.v1',
  tourney: 'pinoy-mahjong.tourney.v1',
} as const;

export function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial));
  return {
    get: (k) => data.get(k) ?? null,
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
}

/**
 * The store for this platform. On iOS (Capacitor) values live in Preferences (UserDefaults), which
 * the OS does not purge the way it can purge WebView localStorage. Preferences is async, so the
 * keys are read once at startup into memory and every write goes through to Preferences.
 */
export async function createPlatformStore(): Promise<KeyValueStore> {
  try {
    if (!Capacitor.isNativePlatform()) return browserStore();
    const cache = memoryStore();
    for (const key of Object.values(STORAGE_KEYS)) {
      const { value } = await Preferences.get({ key });
      if (value !== null) cache.set(key, value);
    }
    return {
      get: (k) => cache.get(k),
      set: (k, v) => {
        cache.set(k, v);
        void Preferences.set({ key: k, value: v }).catch(() => undefined);
      },
      remove: (k) => {
        cache.remove(k);
        void Preferences.remove({ key: k }).catch(() => undefined);
      },
    };
  } catch {
    return browserStore();
  }
}

export function browserStore(): KeyValueStore {
  const fallback = memoryStore();
  const ls = (): Storage | null => {
    try {
      return typeof window !== 'undefined' ? window.localStorage : null;
    } catch {
      return null;
    }
  };
  return {
    get(k) {
      try {
        return ls()?.getItem(k) ?? fallback.get(k);
      } catch {
        return fallback.get(k);
      }
    },
    set(k, v) {
      try {
        const s = ls();
        if (s) s.setItem(k, v);
        else fallback.set(k, v);
      } catch {
        fallback.set(k, v); // quota or blocked: keep it for this session only
      }
    },
    remove(k) {
      try {
        ls()?.removeItem(k);
      } catch {
        /* ignore */
      }
      fallback.remove(k);
    },
  };
}
