// App shell: home → setup / tutorial / statistics → table. The game is saved after every move and
// statistics are folded in as hands finish.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { PINOY_STANDARD } from '../rules/presets';
import type { RulesConfig } from '../rules/schema';
import { loadCustomPresets, type CustomPreset } from '../persistence/presets';
import { type GameSession, type Levels, clearSession, createSession, loadSession, saveSession } from '../persistence/session';
import { type Settings, loadLastSetup, loadSettings, saveLastSetup, saveSettings } from '../persistence/settings';
import type { KeyValueStore } from '../persistence/storage';
import { type Stats, emptyStats, loadStats, saveStats, updateStats } from '../stats/stats';
import { HomeScreen } from './HomeScreen';
import { useGame } from './game/useGame';
import { ResultModal } from './result/ResultModal';
import { RulesOverlay } from './RulesOverlay';
import { SetupScreen, type SetupResult } from './setup/SetupScreen';
import { StatsScreen } from './StatsScreen';
import { Table } from './table/Table';
import { TutorialScreen } from './tutorial/TutorialScreen';
import { unlockAudio } from './feedback/sound';
import { ErrorBoundary } from './ErrorBoundary';
import { scenarioSession } from './e2e';
import './styles.css';

type Screen = 'home' | 'setup' | 'game' | 'stats' | 'tutorial';
const DEFAULT_LEVELS: Levels = ['medium', 'medium', 'medium', 'medium'];

/** `?seed=` fixes the deal. Only for development and end-to-end test builds (QA-09). */
function seedFromUrl(): string | null {
  if (!import.meta.env.DEV && import.meta.env.VITE_E2E !== '1') return null;
  try {
    return new URLSearchParams(window.location.search).get('seed');
  } catch {
    return null;
  }
}

function Game({ session, settings, onChange, onMenu, onSettings }: { session: GameSession; settings: Settings; onChange: (s: GameSession) => void; onMenu: (w: 'home' | 'new') => void; onSettings: (s: Settings) => void }) {
  const game = useGame(session, onChange, settings.speed);
  const [overlay, setOverlay] = useState<null | 'rules' | 'jokers'>(null);
  return (
    <>
      <Table
        game={game}
        levels={game.session.levels}
        sound={settings.sound}
        onToggleSound={() => onSettings({ ...settings, sound: !settings.sound })}
        onMenu={(w) => (w === 'rules' || w === 'jokers' ? setOverlay(w) : onMenu(w))}
      />
      <ResultModal match={game.match} onNext={game.nextHand} onNewGame={() => onMenu('new')} />
      {overlay && <RulesOverlay rules={game.match.rules} onClose={() => setOverlay(null)} {...(overlay === 'jokers' ? { focus: 'jokers' as const } : {})} />}
    </>
  );
}

export function App({ store }: { store: KeyValueStore }) {
  const [settings, setSettingsState] = useState<Settings>(() => loadSettings(store));
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>(() => loadCustomPresets(store));
  const [saved, setSaved] = useState<GameSession | null>(() => loadSession(store));
  const [stats, setStats] = useState<Stats>(() => loadStats(store));
  // E2E builds can open the table in an exact scripted position (?scenario=…)
  // the build-time check lets release builds drop the E2E module entirely
  const [scenario] = useState(() => (import.meta.env.DEV || import.meta.env.VITE_E2E === '1' ? scenarioSession(DEFAULT_LEVELS) : null));
  const [active, setActive] = useState<GameSession | null>(scenario);
  const [screen, setScreen] = useState<Screen>(scenario ? 'game' : 'home');
  const [rulesFor, setRulesFor] = useState<RulesConfig | null>(null);
  const last = useMemo(() => loadLastSetup(store), [store]);

  // browsers (and iOS) only allow sound after a user gesture
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  const setSettings = (s: Settings) => {
    setSettingsState(s);
    saveSettings(store, s);
  };

  const persist = useCallback(
    (s: GameSession) => {
      if (s.scripted) return; // E2E scenario positions are never saved or counted
      setStats((prev) => {
        const next = updateStats(prev, s);
        if (next !== prev) saveStats(store, next);
        return next;
      });
      if (s.match.phase === 'matchOver') {
        clearSession(store);
        setSaved(null);
      } else {
        saveSession(store, s);
        setSaved(s);
      }
    },
    [store],
  );

  const start = ({ rules, presetId, levels }: SetupResult) => {
    // QA-05: starting over replaces the saved game, so ask first
    if (saved && !window.confirm('You have a game in progress. Start a new game and replace it?')) return;
    saveLastSetup(store, { presetId, levels });
    const session = createSession(rules, seedFromUrl() ?? `game-${Date.now().toString(36)}`, levels, settings.speed);
    saveSession(store, session);
    setSaved(session);
    setActive(session);
    setScreen('game');
  };

  return (
    <div className={`app${settings.animation === 'reduced' ? ' reduce-motion' : ''}`}>
      <ErrorBoundary
        onHome={() => setScreen('home')}
        onDiscardGame={() => {
          clearSession(store);
          setSaved(null);
          setActive(null);
          setScreen('home');
        }}
      >
      {screen === 'home' && (
        <HomeScreen
          saved={saved}
          onContinue={() => {
            if (saved) {
              setActive(saved);
              setScreen('game');
            }
          }}
          onNewGame={() => setScreen('setup')}
          onTutorial={() => setScreen('tutorial')}
          onStats={() => setScreen('stats')}
          onRules={() => setRulesFor(PINOY_STANDARD)}
          firstVisit={!saved && stats.hands.played === 0}
        />
      )}
      {screen === 'setup' && (
        <SetupScreen
          store={store}
          customPresets={customPresets}
          onPresetsChange={setCustomPresets}
          initialPresetId={last?.presetId ?? PINOY_STANDARD.id}
          initialLevels={last?.levels ?? DEFAULT_LEVELS}
          settings={settings}
          onSettings={setSettings}
          onStart={start}
          onBack={() => setScreen('home')}
        />
      )}
      {screen === 'tutorial' && <TutorialScreen sound={settings.sound} onExit={() => setScreen('home')} onPlay={() => setScreen('setup')} />}
      {screen === 'stats' && (
        <StatsScreen
          stats={stats}
          onBack={() => setScreen('home')}
          onReset={() => {
            const fresh = { ...emptyStats(), current: stats.current };
            setStats(fresh);
            saveStats(store, fresh);
          }}
        />
      )}
      {screen === 'game' && active && (
        <Game key={`${active.match.seed}|${active.startedAt}`} session={active} settings={settings} onChange={persist} onSettings={setSettings} onMenu={(w) => setScreen(w === 'new' ? 'setup' : 'home')} />
      )}
      {rulesFor && <RulesOverlay rules={rulesFor} onClose={() => setRulesFor(null)} />}
      </ErrorBoundary>
      <div className="rotate-hint" aria-hidden="true">Turn your phone sideways, or make this window wider, to play</div>
    </div>
  );
}
