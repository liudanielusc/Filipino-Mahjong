// Game setup: choose a ruleset (built-in or custom), adjust any house rule, pick AI levels and
// app settings, save/edit/delete custom presets, restore defaults, and start.

import { useMemo, useState } from 'react';
import type { Difficulty } from '../../ai';
import { PRESETS } from '../../rules/presets';
import type { RulesConfig } from '../../rules/schema';
import { validateRules } from '../../rules/validate';
import { type CustomPreset, defaultsFor, deleteCustomPreset, newCustomId, saveCustomPreset } from '../../persistence/presets';
import type { Levels } from '../../persistence/session';
import type { Settings } from '../../persistence/settings';
import type { KeyValueStore } from '../../persistence/storage';
import { SEAT_NAMES } from '../format';
import { FIELDS, GROUPS, type Field } from './fields';

export interface SetupResult {
  rules: RulesConfig;
  presetId: string;
  levels: Levels;
}

interface Props {
  store: KeyValueStore;
  customPresets: CustomPreset[];
  onPresetsChange: (list: CustomPreset[]) => void;
  initialPresetId: string;
  initialLevels: Levels;
  settings: Settings;
  onSettings: (s: Settings) => void;
  onStart: (r: SetupResult) => void;
  onBack: () => void;
}

const LEVELS: Difficulty[] = ['easy', 'medium', 'hard'];
const LEVEL_LABEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

export function SetupScreen(p: Props) {
  const allPresets = useMemo(() => [...PRESETS.map((r) => ({ rules: r, custom: false as const, baseId: r.id })), ...p.customPresets.map((c) => ({ rules: c.rules, custom: true as const, baseId: c.baseId }))], [p.customPresets]);
  const findEntry = (id: string) => allPresets.find((e) => e.rules.id === id) ?? allPresets[0]!;

  const [presetId, setPresetId] = useState(findEntry(p.initialPresetId).rules.id);
  const entry = findEntry(presetId);
  const [draft, setDraft] = useState<RulesConfig>(() => structuredClone(entry.rules));
  const [levels, setLevels] = useState<Levels>(p.initialLevels);
  const [saveName, setSaveName] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const dirty = JSON.stringify(draft) !== JSON.stringify(entry.rules);
  const { errors, warnings } = validateRules(draft);

  const choose = (id: string) => {
    setPresetId(id);
    setDraft(structuredClone(findEntry(id).rules));
    setMessage(null);
  };

  const setField = (f: Field, v: string | boolean) => {
    setDraft((d) => f.set(d, v));
    setMessage(null);
  };

  const saveAsNew = () => {
    const name = saveName.trim();
    if (!name) {
      setMessage('Type a name for the new preset first.');
      return;
    }
    try {
      const rules: RulesConfig = { ...structuredClone(draft), id: newCustomId(name), name, description: `Custom rules based on ${defaultsFor(entry.baseId).name}.` };
      const list = saveCustomPreset(p.store, rules, entry.baseId);
      p.onPresetsChange(list);
      setPresetId(rules.id);
      setDraft(rules);
      setSaveName('');
      setMessage(`Saved “${name}”.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    }
  };

  const saveChanges = () => {
    try {
      p.onPresetsChange(saveCustomPreset(p.store, draft, entry.baseId));
      setMessage(`Saved changes to “${draft.name}”.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    }
  };

  const remove = () => {
    if (!window.confirm(`Delete the preset “${entry.rules.name}”? This cannot be undone.`)) return;
    p.onPresetsChange(deleteCustomPreset(p.store, presetId));
    choose(PRESETS[0]!.id);
    setMessage('Preset deleted.');
  };

  const restoreDefaults = () => {
    const base = defaultsFor(entry.baseId);
    setDraft(entry.custom ? { ...base, id: draft.id, name: draft.name, description: draft.description } : base);
    setMessage(`Rules reset to ${base.name}.`);
  };

  const setAllLevels = (l: Difficulty) => setLevels(['medium', l, l, l]);

  return (
    <div className="screen setup">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={p.onBack}>Back</button>
        <h1>New game</h1>
        <button className="btn btn--primary" disabled={errors.length > 0} onClick={() => p.onStart({ rules: draft, presetId, levels })}>
          Start game
        </button>
      </header>

      <div className="setup__body">
        <aside className="setup__side">
          <section className="panel">
            <h2>Rules</h2>
            <div className="preset-list" role="radiogroup" aria-label="Ruleset">
              {allPresets.map((e) => (
                <button key={e.rules.id} role="radio" aria-checked={e.rules.id === presetId} aria-label={`${e.rules.name}${e.custom ? ' (custom)' : ''}`} className={`preset${e.rules.id === presetId ? ' preset--on' : ''}`} onClick={() => choose(e.rules.id)}>
                  <strong>{e.rules.name}</strong>
                  <span>{e.custom ? 'Custom' : e.rules.description}</span>
                </button>
              ))}
            </div>
            <div className="preset-tools">
              {dirty && <span className="chip">Edited</span>}
              <button className="btn btn--ghost btn--small" onClick={restoreDefaults}>Restore default rules</button>
              {entry.custom && dirty && <button className="btn btn--small" onClick={saveChanges} disabled={errors.length > 0}>Save changes</button>}
              {entry.custom && <button className="btn btn--ghost btn--small" onClick={remove}>Delete preset</button>}
            </div>
            <div className="save-as">
              <input value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="Name for a new preset" aria-label="Name for a new preset" maxLength={40} />
              <button className="btn btn--small" onClick={saveAsNew} disabled={errors.length > 0}>Save as preset</button>
            </div>
            {message && <p className="setup__msg" role="status">{message}</p>}
          </section>

          <section className="panel">
            <h2>Opponents</h2>
            <div className="seg" role="group" aria-label="All opponents">
              {LEVELS.map((l) => (
                <button key={l} className={`seg__btn${levels.slice(1).every((x) => x === l) ? ' seg__btn--on' : ''}`} onClick={() => setAllLevels(l)}>{LEVEL_LABEL[l]}</button>
              ))}
            </div>
            {([1, 2, 3] as const).map((seat) => (
              <label key={seat} className="row">
                <span>{SEAT_NAMES[seat]}</span>
                <select aria-label={`${SEAT_NAMES[seat]} difficulty`} value={levels[seat]} onChange={(e) => setLevels((ls) => { const n = [...ls] as Levels; n[seat] = e.target.value as Difficulty; return n; })}>
                  {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
                </select>
              </label>
            ))}
          </section>

          <section className="panel">
            <h2>App</h2>
            <label className="row">
              <span>Game speed</span>
              <select aria-label="Game speed" value={p.settings.speed} onChange={(e) => p.onSettings({ ...p.settings, speed: e.target.value as Settings['speed'] })}>
                <option value="slow">Slow</option>
                <option value="normal">Normal</option>
                <option value="fast">Fast</option>
              </select>
            </label>
            <label className="row">
              <span>Animation</span>
              <select aria-label="Animation" value={p.settings.animation} onChange={(e) => p.onSettings({ ...p.settings, animation: e.target.value as Settings['animation'] })}>
                <option value="full">Full</option>
                <option value="reduced">Reduced</option>
              </select>
            </label>
            <label className="row row--check">
              <input type="checkbox" aria-label="Sound" checked={p.settings.sound} onChange={(e) => p.onSettings({ ...p.settings, sound: e.target.checked })} />
              <span>Sound</span>
            </label>
          </section>
        </aside>

        <main className="setup__rules" aria-label="House rules">
          {(errors.length > 0 || warnings.length > 0) && (
            <div className={`notice${errors.length ? ' notice--error' : ''}`} role="alert">
              {[...errors, ...warnings].map((m, i) => <p key={i}>{m}</p>)}
            </div>
          )}
          {GROUPS.map((g) => {
            const fields = FIELDS.filter((f) => f.group === g && (!f.visible || f.visible(draft)));
            return (
              <section key={g} className="panel">
                <h2>{g}</h2>
                {fields.map((f) =>
                  f.kind === 'bool' ? (
                    <label key={f.id} className="row row--check" title={f.help}>
                      <input type="checkbox" aria-label={f.label} checked={Boolean(f.get(draft))} onChange={(e) => setField(f, e.target.checked)} />
                      <span>{f.label}</span>
                    </label>
                  ) : (
                    <label key={f.id} className="row" title={f.help}>
                      <span>{f.label}</span>
                      <select aria-label={f.label} value={String(f.get(draft))} onChange={(e) => setField(f, e.target.value)}>
                        {f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </label>
                  ),
                )}
              </section>
            );
          })}
        </main>
      </div>
    </div>
  );
}
