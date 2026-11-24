// Custom rule presets: saved, edited, deleted. Built-in presets are never modified; "restore
// defaults" means starting again from a built-in preset. Custom presets are stored as complete
// RulesConfig objects and re-validated on load, so a corrupted entry is skipped, not trusted.

import { getPreset, PRESETS } from '../rules/presets';
import { RULES_SCHEMA_VERSION, type RulesConfig } from '../rules/schema';
import { validateRules } from '../rules/validate';
import { type KeyValueStore, STORAGE_KEYS } from './storage';

export interface CustomPreset {
  rules: RulesConfig;
  baseId: string;
  updatedAt: string;
}

export function loadCustomPresets(store: KeyValueStore): CustomPreset[] {
  const json = store.get(STORAGE_KEYS.presets);
  if (!json) return [];
  try {
    const list = JSON.parse(json) as CustomPreset[];
    if (!Array.isArray(list)) return [];
    return list.filter(
      (p) => p?.rules?.schemaVersion === RULES_SCHEMA_VERSION && typeof p.rules.id === 'string' && validateRules(p.rules).errors.length === 0,
    );
  } catch {
    return [];
  }
}

function write(store: KeyValueStore, list: CustomPreset[]): void {
  store.set(STORAGE_KEYS.presets, JSON.stringify(list));
}

export function newCustomId(name: string, now = Date.now()): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'preset';
  return `custom-${slug}-${now.toString(36)}`;
}

/** Insert or replace (by rules.id). Refuses invalid rules and the ids of built-in presets. */
export function saveCustomPreset(store: KeyValueStore, rules: RulesConfig, baseId: string, now = new Date()): CustomPreset[] {
  if (PRESETS.some((p) => p.id === rules.id)) throw new Error('Built-in presets cannot be overwritten; save under a new name.');
  const { errors } = validateRules(rules);
  if (errors.length) throw new Error(errors.join(' '));
  if (!rules.name.trim()) throw new Error('Give the preset a name.');
  const list = loadCustomPresets(store).filter((p) => p.rules.id !== rules.id);
  list.push({ rules: structuredClone(rules), baseId, updatedAt: now.toISOString() });
  list.sort((a, b) => a.rules.name.localeCompare(b.rules.name));
  write(store, list);
  return list;
}

export function deleteCustomPreset(store: KeyValueStore, id: string): CustomPreset[] {
  const list = loadCustomPresets(store).filter((p) => p.rules.id !== id);
  write(store, list);
  return list;
}

/** A fresh, editable copy of a built-in preset ("restore defaults"). */
export function defaultsFor(baseId: string): RulesConfig {
  return structuredClone(getPreset(baseId) ?? PRESETS[0]!);
}

export function findRules(store: KeyValueStore, id: string): RulesConfig | undefined {
  return getPreset(id) ?? loadCustomPresets(store).find((p) => p.rules.id === id)?.rules;
}
