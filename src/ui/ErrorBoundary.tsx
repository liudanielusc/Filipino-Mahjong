// Last line of defence (QA-03): a render error shows a recoverable screen instead of a blank one.

import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Return to the home screen (the saved game is kept). */
  onHome: () => void;
  /** Discard the saved game and return home. */
  onDiscardGame: () => void;
}

export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  private reset(then: () => void) {
    this.setState({ failed: false });
    then();
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="screen home" role="alert">
        <div className="home__card">
          <h1 className="home__title">Something went wrong</h1>
          <p className="home__sub">The game hit a problem it could not recover from on its own.</p>
          <div className="home__actions">
            <button className="btn btn--primary btn--big" onClick={() => this.reset(this.props.onHome)}>Back to the menu</button>
            <button className="btn btn--ghost" onClick={() => this.reset(this.props.onDiscardGame)}>Discard the saved game</button>
          </div>
        </div>
      </div>
    );
  }
}
