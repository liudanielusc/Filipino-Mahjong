import { APP_NAME } from '../brand';
import type { GameSession } from '../persistence/session';
import { describeProgress } from '../engine/progression';
import { Tile } from './tiles/Tile';

interface Props {
  saved: GameSession | null;
  onContinue: () => void;
  onNewGame: () => void;
  onTutorial: () => void;
  onPractice: () => void;
  onStats: () => void;
  /** Keep score of a game with real tiles. */
  onScorer: () => void;
  scoring?: boolean;
  /** A tournament night is under way. */
  onTourney?: (() => void) | undefined;
  /** Absent in builds without shared tables. */
  onTogether?: (() => void) | undefined;
  /** This device already belongs to a shared table. */
  seated?: boolean;
  onRules: () => void;
  /** No saved game and no hands played yet: point new players at the tutorial (QA-15). */
  firstVisit?: boolean;
}

export function HomeScreen({ saved, onContinue, onNewGame, onTutorial, onPractice, onStats, onScorer, scoring = false, onTourney, onTogether, seated = false, onRules, firstVisit = false }: Props) {
  return (
    <div className="screen home">
      <div className="home__card">
        <div className="home__tiles" aria-hidden="true">
          <Tile kind={4} size="meld" />
          <Tile kind={13} size="meld" joker />
          <Tile kind={22} size="meld" />
          <Tile kind={34} size="meld" />
        </div>
        <h1 className="home__title">{APP_NAME}</h1>
        <p className="home__sub">16 tiles · jokers · máno and ambitions</p>
        <div className="home__actions">
          {saved && (
            <button className="btn btn--primary btn--big" onClick={onContinue}>
              Continue
              <span className="btn__sub">{saved.match.rules.name} · {describeProgress(saved.match.progress, saved.match.rules)}</span>
            </button>
          )}
          <button className={`btn btn--big${saved ? '' : ' btn--primary'}`} onClick={onNewGame}>New game</button>
          {onTogether && <button className="btn" onClick={onTogether}>{seated ? 'Back to your shared table' : 'Play together'}</button>}
          {onTourney && <button className="btn" onClick={onTourney}>Your tournament night</button>}
          <div className="home__row">
            <button className={`btn ${firstVisit ? 'btn--tip' : 'btn--ghost'}`} onClick={onTutorial}>How to play</button>
            <button className="btn btn--ghost" onClick={onPractice}>Practice</button>
            <button className="btn btn--ghost" onClick={onStats}>Statistics</button>
            <button className="btn btn--ghost" onClick={onRules}>Rules</button>
            <button className="btn btn--ghost home__wide" onClick={onScorer}>{scoring ? 'Your real game’s score' : 'Score a real game'}</button>
          </div>
          {firstVisit && <p className="home__hint">New to Filipino mahjong? Start with How to play: a short guided hand.</p>}
        </div>
      </div>
    </div>
  );
}
