// The score sheet for a game with real tiles. The app deals nothing here: it keeps the score by the table's own rules.

import { useMemo, useState } from 'react';
import type { CustomPreset } from '../../persistence/presets';
import { SEATS, type Seat } from '../../engine/seating';
import { jaiAlaiActive } from '../../engine/progression';
import { INSTANT_LABELS } from '../../rules/labels';
import { PRESETS } from '../../rules/presets';
import type { InstantId } from '../../rules/schema';
import { type HandResult, type TableGame, addInstant, newGame, record, settleUp, stateOf, undo } from '../../scorer/game';
import { METHOD_LABEL, signedUnits, units, windName } from '../format';
import { WinForm } from './WinForm';

interface Props {
  game: TableGame | null;
  customPresets: CustomPreset[];
  onChange: (g: TableGame | null) => void;
  onBack: () => void;
  /** Several tables at once. */
  onTourney?: () => void;
}

export function ScorerScreen({ game, customPresets, onChange, onBack, onTourney }: Props) {
  return game ? <Sheet game={game} onChange={onChange} onBack={onBack} /> : <Start customPresets={customPresets} onStart={onChange} onBack={onBack} {...(onTourney ? { onTourney } : {})} />;
}

function Start({ customPresets, onStart, onBack, onTourney }: { customPresets: CustomPreset[]; onStart: (g: TableGame) => void; onBack: () => void; onTourney?: () => void }) {
  const all = [...PRESETS, ...customPresets.map((c) => c.rules)];
  const [names, setNames] = useState(['', '', '', '']);
  const [rulesId, setRulesId] = useState(all[0]!.id);
  const [dealer, setDealer] = useState<Seat>(0);
  const label = (s: Seat) => names[s]!.trim() || `Player ${s + 1}`;
  return (
    <div className="screen scorer">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onBack}>Back</button>
        <h1>Score a real game</h1>
      </header>
      <p className="stats__small">Playing with real tiles? Enter each win and the app works out the value, who pays what, and who is máno next.</p>
      <div className="stats__cols">
        <section className="panel">
          <h2>Players, in turn order</h2>
          {SEATS.map((s) => <label key={s} className="row save-as"><span>Player {s + 1}</span><input type="text" maxLength={20} autoComplete="off" placeholder={`Player ${s + 1}`} value={names[s]} onChange={(e) => setNames(names.map((n, i) => (i === s ? e.target.value : n)))} /></label>)}
        </section>
        <section className="panel">
          <h2>The table</h2>
          <label className="row"><span>Rules</span><select value={rulesId} onChange={(e) => setRulesId(e.target.value)}>{all.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label className="row"><span>First máno</span><select value={dealer} onChange={(e) => setDealer(Number(e.target.value) as Seat)}>{SEATS.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label>
          <p className="stats__small">House rules you saved under New game are in the list too.</p>
          <div className="coach__actions"><button className="btn btn--primary" onClick={() => onStart(newGame(names, all.find((r) => r.id === rulesId)!, dealer))}>Start scoring</button></div>
          {onTourney && <p className="stats__small">More than one table? <button className="btn btn--small" onClick={onTourney}>Tournament night</button></p>}
        </section>
      </div>
    </div>
  );
}

/** One table's sheet. In a tournament it belongs to a table there (`place`), and ending it hands the scores over (`onFinish`). */
export function Sheet({ game, onChange, onBack, place, onFinish }: { game: TableGame; onChange: (g: TableGame | null) => void; onBack: () => void; place?: string; onFinish?: () => void }) {
  const [view, setView] = useState<'sheet' | 'win' | 'paid' | 'end'>('sheet');
  const state = useMemo(() => stateOf(game), [game]);
  const { names, rules } = game;
  const p = state.progress;
  const jai = jaiAlaiActive(rules);
  if (view === 'win') return <WinForm game={game} state={state} onCancel={() => setView('sheet')} onRecord={(wins, doubles) => { onChange(record(game, wins, doubles)); setView('sheet'); }} />;
  if (view === 'paid') return <Paid game={game} onPick={(reason, to, from) => { onChange(addInstant(game, { reason, to, ...(from !== undefined ? { from } : {}) })); setView('sheet'); }} onCancel={() => setView('sheet')} />;
  if (view === 'end') return <End names={names} balances={state.balances} hands={state.hands.length} onBack={() => setView('sheet')} onEnd={onFinish ?? (() => onChange(null))} {...(onFinish ? { action: 'Use these scores' } : {})} />;
  return (
    <div className="screen scorer">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onBack}>Back</button>
        <h1>{place ? `${place}, hand ${p.handNumber}` : `Hand ${p.handNumber}`}</h1>
        <span className="coach__note">{windName(p.prevailingWind)} round · {rules.name}</span>
      </header>
      <div className="scorer__players">
        {SEATS.map((s) => (
          <section key={s} className={`panel scorer__player${s === p.dealer ? ' scorer__player--mano' : ''}`} aria-label={names[s]}>
            <span className="scorer__name">{names[s]}</span>
            <strong className={state.balances[s]! < 0 ? 'neg' : ''}>{signedUnits(state.balances[s]!)}</strong>
            <span className="stats__small">{s === p.dealer ? `Máno${p.dealerStreak ? `, ${p.dealerStreak} kept` : ''}` : ' '}{jai ? ` · ${p.jaiAlai.markers[s]} of ${rules.jaiAlai.target} markers` : ''}</span>
          </section>
        ))}
      </div>
      <div className="scorer__chips scorer__main">
        <button className="btn btn--primary" onClick={() => setView('win')}>Someone won</button>
        <button className="btn" onClick={() => setView('paid')}>Kang, secret, flowers</button>
        <button className="btn" onClick={() => onChange(record(game, []))}>Nobody won</button>
        <button className="btn btn--ghost" disabled={!game.hands.length && !game.pending.length} onClick={() => onChange(undo(game))}>Undo</button>
        <button className="btn btn--ghost" onClick={() => setView('end')}>End the game</button>
      </div>
      {game.pending.length > 0 && <p className="stats__small">Paid so far in this hand: {game.pending.map((i) => `${names[i.to]}, ${INSTANT_LABELS[i.reason].name.toLowerCase()}`).join(' · ')}</p>}
      {state.hands.length > 0 && (
        <div className="panel scorer__log">
          <table className="stats__table">
            <thead><tr><th>Hand</th><th>Result</th>{SEATS.map((s) => <th key={s} className="num">{names[s]}</th>)}</tr></thead>
            <tbody>{state.hands.map((h, i) => ({ h, i })).reverse().map(({ h, i }) => <tr key={i}><td>{i + 1}</td><td>{resultText(h, names)}</td>{h.net.map((n, s) => <td key={s} className={`num${n < 0 ? ' neg' : ''}`}>{signedUnits(n)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const resultText = (h: HandResult, names: string[]) =>
  h.scores.length ? h.scores.map((s) => `${names[s.facts.seat]}, ${METHOD_LABEL[s.facts.method].toLowerCase()}${s.facts.from !== undefined ? ` on ${names[s.facts.from]}` : ''}: ${units(s.handValue + s.flatValue)}`).join(' · ') : 'Nobody won';

function Paid({ game, onPick, onCancel }: { game: TableGame; onPick: (reason: InstantId, to: Seat, from?: Seat) => void; onCancel: () => void }) {
  const { rules, names } = game;
  const [to, setTo] = useState<Seat>(0);
  const [from, setFrom] = useState<Seat | null>(null);
  const alone = rules.kang.claimedPaidBy === 'discarder';
  const offered = (Object.keys(rules.scoring.table.instants) as InstantId[]).filter((id) => {
    const on = rules.scoring.table.instants[id].enabled && rules.scoring.table.instants[id].value > 0;
    return on && (id === 'beauty' ? rules.visayan.beauty : id === 'news' ? rules.visayan.news : true);
  });
  return (
    <div className="screen scorer">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onCancel}>Back</button>
        <h1>Paid during the hand</h1>
      </header>
      <section className="panel">
        <h2>Who gets paid?</h2>
        <div className="scorer__chips" role="group" aria-label="Who gets paid">{SEATS.map((s) => <button key={s} className="btn btn--small" aria-pressed={to === s} onClick={() => { setTo(s); if (from === s) setFrom(null); }}>{names[s]}</button>)}</div>
        {alone && (
          <div className="scorer__chips" role="group" aria-label="Who discarded">
            <span className="stats__small">For a kang, who discarded it?</span>
            {SEATS.filter((s) => s !== to).map((s) => <button key={s} className="btn btn--small" aria-pressed={from === s} onClick={() => setFrom(s)}>{names[s]}</button>)}
          </div>
        )}
      </section>
      <section className="panel">
        <h2>What for?</h2>
        <div className="scorer__chips">
          {offered.map((id) => (
            <button key={id} className="btn" disabled={id === 'kang' && alone && from === null} onClick={() => onPick(id, to, id === 'kang' && alone ? from! : undefined)}>
              {INSTANT_LABELS[id].name} <span className="stats__small">{units(rules.scoring.table.instants[id].value)}{id === 'kang' && alone ? '' : ' each'}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function End({ names, balances, hands, onBack, onEnd, action = 'Finish and clear the sheet' }: { action?: string; names: string[]; balances: number[]; hands: number; onBack: () => void; onEnd: () => void }) {
  const order = [...SEATS].sort((a, b) => balances[b]! - balances[a]!);
  const pays = settleUp(balances);
  return (
    <div className="screen scorer">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onBack}>Keep playing</button>
        <h1>The final score</h1>
        <span className="coach__note">{hands} {hands === 1 ? 'hand' : 'hands'}</span>
      </header>
      <div className="stats__cols">
        <section className="panel">
          <h2>Standings</h2>
          <ul className="scorer__pays">{order.map((s) => <li key={s}><span>{names[s]}</span><strong className={balances[s]! < 0 ? 'neg' : ''}>{signedUnits(balances[s]!)}</strong></li>)}</ul>
        </section>
        <section className="panel">
          <h2>To even out the chips</h2>
          {pays.length ? <ul className="scorer__pays">{pays.map((x) => <li key={`${x.from}${x.to}`}><span>{names[x.from]} gives {names[x.to]}</span><strong>{units(x.amount)}</strong></li>)}</ul> : <p className="stats__small">Everyone is even.</p>}
          <div className="coach__actions"><button className="btn btn--primary" onClick={onEnd}>{action}</button></div>
        </section>
      </div>
    </div>
  );
}
