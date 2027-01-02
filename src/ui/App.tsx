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
import { type Progress, addHand, dayKey, loadProgress, saveProgress } from '../coach/progress';
import { type Review, reviewHand } from '../coach/review';
import { type TableGame, loadGame, saveGame } from '../scorer/game';
import { isCode, readCode, relayUrl } from '../room/link';
import { type Tourney, loadTourney, saveTourney } from '../tourney/tourney';
import { type SavedRoom, loadRoom, saveRoom } from '../room/saved';
import { HomeScreen } from './HomeScreen';
import { useGame } from './game/useGame';
import { PracticeScreen } from './practice/PracticeScreen';
import { ReviewModal } from './practice/ReviewModal';
import { ResultModal } from './result/ResultModal';
import { RulesOverlay } from './RulesOverlay';
import { ScorerScreen } from './scorer/ScorerScreen';
import { SetupScreen, type SetupResult } from './setup/SetupScreen';
import { StatsScreen } from './StatsScreen';
import { TogetherScreen } from './together/TogetherScreen';
import { Table } from './table/Table';
import { TourneyScreen } from './tourney/TourneyScreen';
import { TutorialScreen } from './tutorial/TutorialScreen';
import { unlockAudio } from './feedback/sound';
import { ErrorBoundary } from './ErrorBoundary';
import { scenarioSession } from './e2e';
import './styles.css';

type Screen = 'home' | 'setup' | 'game' | 'stats' | 'tutorial' | 'practice' | 'scorer' | 'tourney' | 'together';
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

/** Where shared tables live, or null: then the app has no trace of them and stays offline. */
const RELAY = relayUrl();

/** An invitation link opens the app with ?table=CODE. */
function invitation(): string | undefined {
  if (!RELAY) return undefined;
  const code = readCode(window.location.search);
  return window.location.search.includes('table=') && isCode(code) ? code : undefined;
}

function Game({ session, settings, onChange, onMenu, onPractice, onReviewed, onSettings }: { session: GameSession; settings: Settings; onChange: (s: GameSession) => void; onMenu: (w: 'home' | 'new') => void; onPractice: () => void; onReviewed: (hand: { key: string; review: Review; rules: RulesConfig }) => void; onSettings: (s: Settings) => void }) {
  const game = useGame(session, onChange, settings.speed);
  const [overlay, setOverlay] = useState<null | 'rules' | 'jokers' | 'review'>(null);
  const { match, startedAt, scripted } = game.session;
  const hands = match.history.length, over = match.phase !== 'playing' && hands > 0 && !scripted;
  const review = useMemo(() => (over ? reviewHand(match, hands - 1) : null), [over, hands]); // eslint-disable-line react-hooks/exhaustive-deps -- a finished hand does not change
  useEffect(() => {
    if (review) onReviewed({ key: `${match.seed}|${startedAt}|${hands}`, review, rules: match.rules });
  }, [review]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Table
        game={game}
        levels={game.session.levels}
        sound={settings.sound}
        onToggleSound={() => onSettings({ ...settings, sound: !settings.sound })}
        onMenu={(w) => (w === 'rules' || w === 'jokers' ? setOverlay(w) : onMenu(w))}
      />
      <ResultModal match={game.match} onNext={game.nextHand} onNewGame={() => onMenu('new')} {...(review ? { onReview: () => setOverlay('review') } : {})} />
      {overlay === 'review' && review && <ReviewModal review={review} match={game.match} onClose={() => setOverlay(null)} onPractice={onPractice} />}
      {overlay && overlay !== 'review' && <RulesOverlay rules={game.match.rules} onClose={() => setOverlay(null)} {...(overlay === 'jokers' ? { focus: 'jokers' as const } : {})} />}
    </>
  );
}

export function App({ store }: { store: KeyValueStore }) {
  const [settings, setSettingsState] = useState<Settings>(() => loadSettings(store));
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>(() => loadCustomPresets(store));
  const [saved, setSaved] = useState<GameSession | null>(() => loadSession(store));
  const [stats, setStats] = useState<Stats>(() => loadStats(store));
  const [progress, setProgressState] = useState<Progress>(() => loadProgress(store));
  const [table, setTableState] = useState<TableGame | null>(() => loadGame(store));
  const [tourney, setTourneyState] = useState<Tourney | null>(() => loadTourney(store));
  // E2E builds can open the table in an exact scripted position (?scenario=…)
  // the build-time check lets release builds drop the E2E module entirely
  const [scenario] = useState(() => (import.meta.env.DEV || import.meta.env.VITE_E2E === '1' ? scenarioSession(DEFAULT_LEVELS) : null));
  const [active, setActive] = useState<GameSession | null>(scenario);
  const [room, setRoomState] = useState<SavedRoom | null>(() => (RELAY ? loadRoom(store) : null));
  const [invited] = useState(invitation);
  const [screen, setScreen] = useState<Screen>(scenario ? 'game' : invited ? 'together' : 'home');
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

  const setProgress = useCallback(
    (next: Progress | ((p: Progress) => Progress)) =>
      setProgressState((prev) => {
        const p = typeof next === 'function' ? next(prev) : next;
        if (p !== prev) saveProgress(store, p);
        return p;
      }),
    [store],
  );

  const setTourney = (t: Tourney | null) => {
    setTourneyState(t);
    saveTourney(store, t);
  };

  const setTable = (g: TableGame | null) => {
    setTableState(g);
    saveGame(store, g);
  };

  const setRoom = (r: SavedRoom | null) => {
    setRoomState(r);
    saveRoom(store, r);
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
          onPractice={() => setScreen('practice')}
          onStats={() => setScreen('stats')}
          onScorer={() => setScreen('scorer')}
          scoring={table !== null}
          onTourney={tourney ? () => setScreen('tourney') : undefined}
          onTogether={RELAY ? () => setScreen('together') : undefined}
          seated={room !== null}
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
      {screen === 'practice' && <PracticeScreen customPresets={customPresets} progress={progress} onChange={setProgress} onBack={() => setScreen('home')} />}
      {screen === 'scorer' && <ScorerScreen game={table} customPresets={customPresets} onChange={setTable} onBack={() => setScreen('home')} onTourney={() => setScreen('tourney')} />}
      {screen === 'tourney' && <TourneyScreen tourney={tourney} customPresets={customPresets} onChange={setTourney} onBack={() => setScreen('home')} />}
      {screen === 'together' && RELAY && (
        // an invitation to another table wins over the one this phone was at
        <TogetherScreen
          url={RELAY}
          saved={invited && room?.code !== invited ? null : room}
          invited={invited}
          customPresets={customPresets}
          settings={settings}
          onSettings={setSettings}
          onSave={setRoom}
          onBack={() => setScreen('home')}
          seed={() => seedFromUrl() ?? `table-${Date.now().toString(36)}`}
        />
      )}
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
        <Game key={`${active.match.seed}|${active.startedAt}`} session={active} settings={settings} onChange={persist} onSettings={setSettings} onPractice={() => setScreen('practice')} onReviewed={(hand) => setProgress((p) => addHand(p, { ...hand, day: dayKey() }))} onMenu={(w) => setScreen(w === 'new' ? 'setup' : 'home')} />
      )}
      {rulesFor && <RulesOverlay rules={rulesFor} onClose={() => setRulesFor(null)} />}
      </ErrorBoundary>
      <div className="rotate-hint" aria-hidden="true">Turn your phone sideways, or make this window wider, to play</div>
    </div>
  );
}
