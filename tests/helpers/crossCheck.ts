// Win cross-check shared by the simulations: every win the engine offers must also settle.
import { legalActions, seatsToAct } from '../../src/engine/hand';
import { applyMatchAction, type MatchState } from '../../src/engine/match';
import type { Seat } from '../../src/engine/seating';
import { checkMatchInvariants } from './invariants';

/** Plays every win currently on offer on a copy of the match and checks that the hand settles. */
export function crossCheckWins(m: MatchState): string[] {
  const problems: string[] = [];
  if (m.phase !== 'playing') return problems;
  for (const seat of seatsToAct(m.hand, m.rules)) {
    for (const win of legalActions(m.hand, m.rules, seat).filter((a) => a.type === 'selfDrawWin' || a.type === 'claimWin')) {
      try {
        let x = applyMatchAction(m, win).match;
        for (let guard = 0; x.phase === 'playing' && x.hand.step === 'claims' && guard < 8; guard++) {
          const other = seatsToAct(x.hand, x.rules)[0]!;
          const pass = legalActions(x.hand, x.rules, other).find((a) => a.type === 'pass');
          if (!pass) break;
          x = applyMatchAction(x, pass).match;
        }
        if (x.phase === 'playing') throw new Error(`hand did not end (step ${x.hand.step})`);
        const last = x.history.at(-1)!;
        if (last.result.kind !== 'win') throw new Error('offered win ended in a draw');
        if (!last.result.wins.some((w) => w.seat === seat)) {
          // Head bump: a seat nearer the discarder that already called the win takes it instead.
          const claim = m.hand.claim;
          const dist = (s: Seat) => (s - (claim?.from ?? 0) + 4) % 4;
          const bumpedBy = last.result.wins.every((w) => claim?.responses[w.seat]?.type === 'claimWin' && dist(w.seat) < dist(seat));
          if (!(win.type === 'claimWin' && m.rules.claims.multipleWin === 'headBump' && bumpedBy)) {
            throw new Error(`offered win was not recorded (responses ${JSON.stringify(claim?.responses)}, winners ${last.result.wins.map((w) => w.seat).join(',')})`);
          }
        }
        if (!last.scores.every((s) => s.handValue + s.flatValue > 0)) throw new Error('a win scored nothing');
        if (x.balances.reduce((a, b) => a + b, 0) !== 0) throw new Error('balances do not sum to zero');
        checkMatchInvariants(x);
      } catch (e) {
        problems.push(`${win.type} by seat ${seat}: ${(e as Error).message}`);
      }
    }
  }
  return problems;
}

export function legalWinCount(m: MatchState): number {
  return seatsToAct(m.hand, m.rules).reduce<number>(
    (n, s) => n + legalActions(m.hand, m.rules, s).filter((a) => a.type === 'selfDrawWin' || a.type === 'claimWin').length,
    0,
  );
}
