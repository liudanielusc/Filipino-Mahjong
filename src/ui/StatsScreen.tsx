import { AMBITION_LABELS } from '../rules/labels';
import type { AmbitionId } from '../rules/schema';
import { type Stats, summarize } from '../stats/stats';
import { METHOD_LABEL, signedUnits, units } from './format';
import type { WinMethod } from '../engine/hand';

const pct = (v: number | null) => (v === null ? '—' : `${v}%`);
const u = (q: number | null, signed = false) => (q === null ? '—' : signed ? signedUnits(Math.round(q)) : units(Math.round(q)));

function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="kpi">
      <span className="kpi__value">{value}</span>
      <span className="kpi__label">{label}</span>
      {note && <span className="kpi__note">{note}</span>}
    </div>
  );
}

export function StatsScreen({ stats, onBack, onReset }: { stats: Stats; onBack: () => void; onReset: () => void }) {
  const s = summarize(stats);
  const patterns = (Object.entries(stats.patterns) as [AmbitionId, number][]).sort((a, b) => b[1] - a[1]);
  const maxPattern = Math.max(1, ...patterns.map(([, n]) => n));
  const empty = stats.hands.played === 0;

  return (
    <div className="screen stats">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onBack}>Back</button>
        <h1>Statistics</h1>
        {!empty && (
          <button className="btn btn--ghost btn--small" onClick={() => window.confirm('Reset all statistics? This cannot be undone.') && onReset()}>
            Reset
          </button>
        )}
      </header>
      {empty ? (
        <p className="stats__empty">Play a hand and your statistics will appear here.</p>
      ) : (
        <>
          <section className="kpis" aria-label="Summary">
            <Kpi label="Games completed" value={String(s.gamesCompleted)} note={`${s.gamesWon} won · ${pct(s.gameWinRate)}`} />
            <Kpi label="Hands played" value={String(s.handsPlayed)} note={`${s.draws} drawn`} />
            <Kpi label="Hands won" value={pct(s.handWinRate)} note={`${stats.hands.wins} wins`} />
            <Kpi label="Self-draw wins" value={pct(s.selfDrawShare)} note={`${s.discardWins} on discards`} />
            <Kpi label="Dealt in" value={pct(s.dealInRate)} note="of hands" />
            <Kpi label="Average per hand" value={u(s.avgNetPerHand, true)} note={`per game ${u(s.avgNetPerGame, true)}`} />
            <Kpi label="Average winning hand" value={u(s.avgWinValue)} />
            <Kpi label="Wins with a joker" value={pct(s.jokerWinShare)} note={s.avgJokersPerJokerWin ? `${s.avgJokersPerJokerWin.toFixed(1)} jokers each` : undefined} />
            <Kpi label="As máno" value={pct(s.dealerWinRate)} note={`longest streak ${s.longestDealerStreak}`} />
            <Kpi label="Average game" value={s.avgGameMinutes === null ? '—' : `${Math.round(s.avgGameMinutes)} min`} />
          </section>

          <div className="stats__cols">
            <section className="panel">
              <h2>Best hand</h2>
              {stats.bestHand ? (
                <>
                  <p className="stats__best">{units(stats.bestHand.handValue)} units · {METHOD_LABEL[stats.bestHand.method as WinMethod] ?? stats.bestHand.method}</p>
                  <p className="stats__small">{stats.bestHand.ambitions.join(' · ')}</p>
                  <p className="stats__small">{stats.bestHand.rules} · {new Date(stats.bestHand.date).toLocaleDateString()}</p>
                </>
              ) : (
                <p className="stats__small">No wins yet.</p>
              )}
            </section>

            <section className="panel">
              <h2>Your winning patterns</h2>
              {patterns.length === 0 && <p className="stats__small">None yet.</p>}
              <ul className="bars">
                {patterns.map(([id, n]) => (
                  <li key={id}>
                    <span className="bars__label">{AMBITION_LABELS[id].name}</span>
                    <span className="bars__track"><span className="bars__fill" style={{ width: `${(n / maxPattern) * 100}%` }} /></span>
                    <span className="bars__n">{n}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="panel">
              <h2>Opponents</h2>
              <table className="stats__table">
                <thead><tr><th>Level</th><th className="num">Hands</th><th className="num">Win rate</th><th className="num">Avg / hand</th></tr></thead>
                <tbody>
                  {(['easy', 'medium', 'hard'] as const).filter((l) => stats.opponents[l].hands > 0).map((l) => {
                    const o = stats.opponents[l];
                    return (
                      <tr key={l}>
                        <td>{l[0]!.toUpperCase() + l.slice(1)}</td>
                        <td className="num">{o.hands}</td>
                        <td className="num">{Math.round((o.wins / o.hands) * 100)}%</td>
                        <td className="num">{signedUnits(Math.round(o.netQ / o.hands))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="stats__small">Per opponent seat. Values in units (4 quarter-units = 1 unit).</p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
