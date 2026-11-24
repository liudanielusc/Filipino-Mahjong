// Deep-merge helpers for custom presets: a custom preset is a base preset plus a sparse override.

import type { DeepPartial, RulesConfig } from './schema';

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function deepMerge<T>(base: T, overrides: DeepPartial<T> | undefined): T {
  const out = structuredClone(base) as unknown;
  if (!overrides) return out as T;
  (function merge(dst: Record<string, unknown>, src: Record<string, unknown>) {
    for (const [k, v] of Object.entries(src)) {
      if (v === undefined) continue;
      const cur = dst[k];
      if (isPlainObject(v) && isPlainObject(cur)) merge(cur, v);
      else dst[k] = structuredClone(v);
    }
  })(out as Record<string, unknown>, overrides as Record<string, unknown>);
  return out as T;
}

export function customizeRules(
  base: RulesConfig,
  overrides: DeepPartial<RulesConfig>,
  meta?: { id?: string; name?: string; description?: string },
): RulesConfig {
  const merged = deepMerge(base, overrides);
  if (meta?.id) merged.id = meta.id;
  if (meta?.name) merged.name = meta.name;
  if (meta?.description) merged.description = meta.description;
  return merged;
}

export function deepFreeze<T>(obj: T): Readonly<T> {
  if (isPlainObject(obj) || Array.isArray(obj)) {
    Object.values(obj as object).forEach((v) => deepFreeze(v));
    Object.freeze(obj);
  }
  return obj;
}
