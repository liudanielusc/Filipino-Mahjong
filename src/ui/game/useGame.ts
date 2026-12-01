// React driver: owns the GameSession, runs AI seats on a timer, exposes the human's legal actions
// and persists the session after every change. Every move goes through the engine's checks.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { type Action, IllegalActionError, legalActions } from '../../engine/hand';
import type { Seat } from '../../engine/seating';
import type { GameSession, Speed } from '../../persistence/session';
import { HUMAN, applyAi, applyHuman, nextAiSeat, nextHand as nextHandSession } from './driver';

export { HUMAN };

const DELAYS: Record<Speed, { turn: number; claim: number }> = {
  slow: { turn: 1100, claim: 450 },
  normal: { turn: 650, claim: 280 },
  fast: { turn: 260, claim: 120 },
};

export interface GameApi {
  session: GameSession;
  match: GameSession['match'];
  legal: Action[];
  /** AI seat about to move (for the turn indicator). */
  thinking: Seat | null;
  act: (a: Action) => void;
  nextHand: () => void;
  error: string | null;
}

export function useGame(initial: GameSession, onChange: (s: GameSession) => void, speed: Speed): GameApi {
  // The caller keys this component by session, so a new game remounts with fresh state.
  const [session, setSession] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onChange(session);
  }, [session, onChange]);

  const aiSeat = useMemo(() => nextAiSeat(session), [session]);

  useEffect(() => {
    if (aiSeat === null) return;
    const delay = session.match.hand.step === 'claims' ? DELAYS[speed].claim : DELAYS[speed].turn;
    const id = window.setTimeout(() => {
      setSession((s) => {
        if (s !== session) return s;
        try {
          return applyAi(s, aiSeat);
        } catch {
          setError('An opponent could not move. Return to the menu and continue to retry.');
          return s;
        }
      });
    }, delay);
    return () => window.clearTimeout(id);
  }, [session, aiSeat, speed]);

  const match = session.match;
  const legal = useMemo(
    () => (match.phase === 'playing' && aiSeat === null ? legalActions(match.hand, match.rules, HUMAN) : []),
    [match, aiSeat],
  );

  const act = useCallback((a: Action) => {
    setSession((s) => {
      try {
        return applyHuman(s, a);
      } catch (e) {
        // A stale tap (double tap, a tap that landed after the AI moved) is simply ignored: the
        // engine refused it, nothing changed. Anything else is unexpected and is reported plainly.
        if (!(e instanceof IllegalActionError)) setError('Something went wrong with that move. The game is unchanged.');
        return s;
      }
    });
  }, []);

  // errors fade out on their own
  useEffect(() => {
    if (!error) return;
    const id = window.setTimeout(() => setError(null), 4000);
    return () => window.clearTimeout(id);
  }, [error]);

  const nextHand = useCallback(() => setSession((s) => nextHandSession(s)), []);

  return { session, match, legal, thinking: aiSeat, act, nextHand, error };
}
