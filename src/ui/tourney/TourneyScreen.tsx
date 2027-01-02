// A tournament night: the list of players, each round's tables, their scores, and the standings.

import { useMemo, useState } from 'react';
import type { CustomPreset } from '../../persistence/presets';
import { PRESETS } from '../../rules/presets';
import { Q_PER_UNIT } from '../../rules/scoringTables';
import { stateOf } from '../../scorer/game';
import { MAX_ROUNDS, type Tourney, asText, canUndraw, enter, finishSheet, isFinal, isOver, nextRound, openSheet, problem, roundDone, scoreProblem, sheet, standings, start, undraw } from '../../tourney/tourney';
import { signedUnits } from '../format';
import { Sheet } from '../scorer/ScorerScreen';

interface Props { tourney: Tourney | null; customPresets: CustomPreset[]; onChange: (t: Tourney | null) => void; onBack: () => void; seed?: () => string }

export function TourneyScreen({ tourney, customPresets, onChange, onBack, seed = () => `night ${Date.now().toString(36)}` }: Props) {
  return tourney ? <Night t={tourney} onChange={onChange} onBack={onBack} /> : <Setup customPresets={customPresets} onStart={onChange} onBack={onBack} seed={seed} />;
}

function Setup({ customPresets, onStart, onBack, seed }: { customPresets: CustomPreset[]; onStart: (t: Tourney) => void; onBack: () => void; seed: () => string }) {
  const all = [...PRESETS, ...customPresets.map((c) => c.rules)];
  const [name, setName] = useState('');
  const [list, setList] = useState('');
  const [rounds, setRounds] = useState(4);
  const [finals, setFinals] = useState(true);
  const [rulesId, setRulesId] = useState(all[0]!.id);
  const players = list.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
  const why = problem({ players });
  return (
    <div className="screen scorer">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onBack}>Back</button>
        <h1>Tournament night</h1>
      </header>
      <p className="stats__small">Two to eight tables of real mahjong. The app draws the seats so people meet new opponents, and keeps the standings.</p>
      <div className="stats__cols">
        <section className="panel">
          <h2>Players</h2>
          <label className="tourney__list"><span>One name on each line</span><textarea rows={9} value={list} onChange={(e) => setList(e.target.value)} autoComplete="off" /></label>
          <p className="stats__small" role="status">{players.length ? `${players.length} players${why ? `. ${why}` : ` at ${players.length / 4} tables.`}` : 'Names stay on this device.'}</p>
        </section>
        <section className="panel">
          <h2>The night</h2>
          <label className="row save-as"><span>Name</span><input type="text" maxLength={40} autoComplete="off" placeholder="Tournament night" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="row"><span>Rounds</span><select value={rounds} onChange={(e) => setRounds(Number(e.target.value))}>{Array.from({ length: MAX_ROUNDS }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>
          <label className="row"><span>Last round by standings: the best four play for first</span><input type="checkbox" checked={finals} onChange={(e) => setFinals(e.target.checked)} /></label>
          <label className="row"><span>Rules</span><select value={rulesId} onChange={(e) => setRulesId(e.target.value)}>{all.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <p className="stats__small">Agree on how long a round lasts: a number of hands, or a clock.</p>
          <div className="coach__actions"><button className="btn btn--primary" disabled={why !== null} onClick={() => onStart(start({ name, players, rules: all.find((r) => r.id === rulesId)!, rounds, finals, seed: seed() }))}>Draw the seats</button></div>
        </section>
      </div>
    </div>
  );
}

type Open = null | { round: number; table: number; how: 'type' | 'sheet' } | 'end';

function Night({ t, onChange, onBack }: { t: Tourney; onChange: (t: Tourney | null) => void; onBack: () => void }) {
  const [open, setOpen] = useState<Open>(null);
  const [round, setRound] = useState(t.played.length - 1);
  const [copied, setCopied] = useState<string | null>(null);
  const rows = useMemo(() => standings(t), [t]);
  const at = Math.min(round, t.played.length - 1), r = t.played[at]!, latest = at === t.played.length - 1, over = isOver(t);
  const copy = (what: 'standings' | 'seats') => {
    const done = () => setCopied(what), text = asText(t, what);
    navigator.clipboard?.writeText(text).then(done, () => setCopied('failed'));
  };

  if (open === 'end') {
    return (
      <div className="screen scorer">
        <header className="screen__header"><button className="btn btn--ghost btn--small" onClick={() => setOpen(null)}>Back</button><h1>End the night?</h1></header>
        <section className="panel"><p>This clears the players, the rounds and the standings from this device. Copy the standings first if you want to keep them.</p>
          <div className="coach__actions"><button className="btn" onClick={() => copy('standings')}>{copied === 'standings' ? 'Copied' : 'Copy the standings'}</button><button className="btn btn--primary" onClick={() => onChange(null)}>Clear the night</button></div></section>
      </div>
    );
  }
  if (open) {
    const { round: ro, table } = open, here = t.played[ro]!, g = here.sheets[table];
    const title = `Table ${table + 1}`;
    if (open.how === 'sheet' && g) return <Sheet game={g} onChange={(x) => onChange(sheet(t, ro, table, x))} onBack={() => setOpen(null)} place={title} onFinish={() => { onChange(finishSheet(t, ro, table)); setOpen(null); }} />;
    return <TypeScores title={`${title}, round ${ro + 1}`} names={here.tables[table]!.map((p) => t.players[p]!)} was={here.results[table] ?? null} onCancel={() => setOpen(null)} onEnter={(x) => { onChange(enter(t, ro, table, x)); setOpen(null); }} />;
  }
  return (
    <div className="screen scorer">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onBack}>Back</button>
        <h1>{t.name}</h1>
        <span className="coach__note">{over ? 'Finished' : `Round ${t.played.length} of ${t.rounds}`}</span>
      </header>
      {over && <p className="stats__best" role="status">{rows.filter((x) => x.place === 1).map((x) => x.name).join(' and ')} {rows.filter((x) => x.place === 1).length > 1 ? 'share first place.' : 'wins the night.'}</p>}
      {t.played.length > 1 && <div className="scorer__chips" role="group" aria-label="Round">{t.played.map((_, i) => <button key={i} className="btn btn--small" aria-pressed={i === at} onClick={() => setRound(i)}>Round {i + 1}</button>)}</div>}
      <div className="stats__cols">
        <div className="tourney__tables">
          {isFinal(t, at) && <p className="stats__small">Seated by the standings: table 1 plays for first place.</p>}
          {r.tables.map((ps, i) => {
            const res = r.results[i], g = r.sheets[i];
            return (
              <section key={i} className="panel" aria-label={`Table ${i + 1}`}>
                <h2>Table {i + 1}</h2>
                <ul className="scorer__pays">{ps.map((p, j) => <li key={p}><span>{t.players[p]}{j === 0 ? <small> máno first</small> : ''}</span><strong className={res && res[j]! < 0 ? 'neg' : ''}>{res ? signedUnits(res[j]!) : g ? signedUnits(stateOf(g).balances[j]!) : ''}</strong></li>)}</ul>
                <div className="scorer__chips">
                  <button className={`btn btn--small${res ? ' btn--ghost' : ''}`} onClick={() => setOpen({ round: at, table: i, how: 'type' })}>{res ? 'Correct the scores' : 'Enter the scores'}</button>
                  {!res && <button className="btn btn--small" onClick={() => { if (!g) onChange(sheet(t, at, i, openSheet(t, at, i))); setOpen({ round: at, table: i, how: 'sheet' }); }}>{g ? `Score sheet, ${g.hands.length} ${g.hands.length === 1 ? 'hand' : 'hands'}` : 'Score hand by hand'}</button>}
                </div>
              </section>
            );
          })}
          {latest && !over && (
            <div className="scorer__chips">
              <button className="btn btn--primary" disabled={!roundDone(r)} onClick={() => { const next = nextRound(t); onChange(next); setRound(next.played.length - 1); setCopied(null); }}>{isFinal(t, t.played.length) ? 'Seat the finals' : 'Draw the next round'}</button>
              {canUndraw(t) && <button className="btn btn--ghost" onClick={() => { onChange(undraw(t)); setRound(t.played.length - 2); }}>Take this draw back</button>}
              <button className="btn btn--ghost" onClick={() => copy('seats')}>{copied === 'seats' ? 'Copied' : 'Copy the seats'}</button>
            </div>
          )}
        </div>
        <section className="panel">
          <h2>Standings</h2>
          <table className="stats__table" aria-label="Standings">
            <thead><tr><th /><th>Player</th><th className="num">Points</th><th className="num">Units</th></tr></thead>
            <tbody>{rows.map((x) => <tr key={x.player}><td>{x.place}</td><td>{x.name}</td><td className="num">{Math.round(x.points * 10) / 10}</td><td className={`num${x.units < 0 ? ' neg' : ''}`}>{signedUnits(x.units)}</td></tr>)}</tbody>
          </table>
          <p className="stats__small">First at a table earns 4 points, second 2, third 1. Level on points, the most units won leads.</p>
          <div className="scorer__chips"><button className="btn btn--small" onClick={() => copy('standings')}>{copied === 'standings' ? 'Copied' : 'Copy the standings'}</button><button className="btn btn--small btn--ghost" onClick={() => setOpen('end')}>End the night</button></div>
          {copied === 'failed' && <p className="stats__small">This device did not allow copying.</p>}
        </section>
      </div>
    </div>
  );
}

function TypeScores({ title, names, was, onEnter, onCancel }: { title: string; names: string[]; was: number[] | null; onEnter: (scores: number[]) => void; onCancel: () => void }) {
  const [text, setText] = useState(() => (was ?? [null, null, null, null]).map((x) => (x === null ? '' : String(x / Q_PER_UNIT))));
  const typed = text.map((x) => (x.trim() === '' ? null : Number(x.trim().replace('−', '-')) * Q_PER_UNIT));
  // three scores settle the fourth
  const blank = typed.filter((x) => x === null).length, fill = -typed.reduce<number>((a, b) => a + (b ?? 0), 0);
  const scores = typed.map((x) => (x === null && blank === 1 ? fill : x ?? NaN)), why = scoreProblem(scores);
  return (
    <div className="screen scorer">
      <header className="screen__header"><button className="btn btn--ghost btn--small" onClick={onCancel}>Back</button><h1>{title}</h1></header>
      <section className="panel">
        <h2>Units won or lost</h2>
        {names.map((n, i) => <label key={n} className="row"><span>{n}</span><input type="text" inputMode="text" autoComplete="off" className="tourney__score" placeholder={blank === 1 && typed[i] === null && Number.isFinite(fill) ? String(fill / Q_PER_UNIT) : '0'} value={text[i]} onChange={(e) => setText(text.map((x, j) => (j === i ? e.target.value : x)))} /></label>)}
        <p className="stats__small" role="status">{blank > 1 ? 'Use a minus sign for a loss. Once three are in, the fourth follows.' : why ?? 'These add up.'}</p>
        <div className="coach__actions"><button className="btn btn--primary" disabled={why !== null} onClick={() => onEnter(scores)}>Save the scores</button></div>
      </section>
    </div>
  );
}
