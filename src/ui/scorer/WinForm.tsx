// One win at a real table: who, how, and the hand, tile by tile. The value and the payments appear as soon as the tiles make
// a winning hand. A table that has already agreed the value can type that instead.

import { useMemo, useState } from 'react';
import type { WinMethod } from '../../engine/hand';
import { SEATS, type Seat } from '../../engine/seating';
import { type Kind, kindInfo } from '../../rules/catalog';
import { Q_PER_UNIT } from '../../rules/scoringTables';
import { buildTileSet } from '../../rules/tileset';
import { netOf, settle, type TableGame, type TableState, type WinRecord } from '../../scorer/game';
import { canHold, canOpen, kindsOfSet, missing, type OpenSet, type OpenType, openTypes, scoreEntry, tilesNeeded, type WinEntry } from '../../scorer/win';
import type { WinScore } from '../../scoring/evaluate';
import { METHOD_LABEL, kindName, signedUnits, units } from '../format';
import { Tile } from '../tiles/Tile';

const HOW: Record<WinMethod, string> = { discard: 'Tódas: on a discard', selfDraw: 'Búnot: drew it', robbedSagasa: 'Robbed a sagása', bisaklat: 'Bisaklat: dealt hand' };
const SET_NAME: Record<OpenType, string> = { chow: 'Open chow', pung: 'Open pung', kang: 'Kang', secret: 'Secret', sagasa: 'Sagása', beauty: 'Beauty', news: 'NEWS' };
type Target = 'hand' | 'flipped' | OpenType;
const whole = (t: OpenType) => t === 'beauty' || t === 'news';

export function WinForm({ game, state, onRecord, onCancel }: { game: TableGame; state: TableState; onRecord: (wins: WinRecord[], doubles: boolean) => void; onCancel: () => void }) {
  const { rules, names } = game;
  const dealer = state.progress.dealer;
  const at = { dealer, dealerStreak: state.progress.dealerStreak, doubles: false };
  const [by, setBy] = useState<'tiles' | 'value'>('tiles');
  const [target, setTarget] = useState<Target>(rules.joker.enabled ? 'flipped' : 'hand');
  const [doubles, setDoubles] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [value, setValue] = useState('1');
  const [others, setOthers] = useState<WinRecord[]>([]); // earlier winners on the same discard
  const blank = (p: Partial<WinEntry> = {}): WinEntry => ({ seat: 0, method: 'discard', open: [], hand: [], winning: null, flipped: null, flowers: 0, early: false, lastCopy: false, ...p });
  const [e, setE] = useState<WinEntry>(blank);
  const set = (p: Partial<WinEntry>) => setE((x) => ({ ...x, ...p }));
  const taken = others.map((w) => ('tiles' in w ? w.tiles.seat : w.agreed.seat));
  const setWho = (seat: Seat) => setE(({ from, ...x }) => ({ ...x, seat, ...(from !== undefined && from !== seat ? { from } : {}) }));
  const setHow = (method: WinMethod) => setE(({ from, ...x }) => ({ ...x, method, ...(from !== undefined && (method === 'discard' || method === 'robbedSagasa') ? { from } : {}) }));
  const needsFrom = e.method === 'discard' || e.method === 'robbedSagasa';
  const playable = useMemo(() => buildTileSet(rules).playableKinds, [rules]);

  const q = Math.round(Number(value) * Q_PER_UNIT);
  const draft: WinRecord = by === 'tiles' ? { tiles: e } : { agreed: { seat: e.seat, method: e.method, value: q, ...(needsFrom && e.from !== undefined ? { from: e.from } : {}) } };
  const problem = by === 'tiles' ? (() => { const r = scoreEntry(e, rules, at); return r.ok ? null : r.reason; })()
    : needsFrom && e.from === undefined ? 'Say whose tile it was won on.' : !(q > 0 && q <= 4000) ? 'Enter what the hand is worth, in quarters such as 1.75.' : null;
  const result = problem ? null : settle({ instants: [], doubles, wins: [...others, draft] }, rules, state.progress);

  const tap = (kind: Kind) => {
    if (target === 'flipped') {
      set({ flipped: kind });
      setTarget('hand');
    } else if (target === 'hand') set({ hand: [...e.hand, kind].sort((a, b) => a - b) });
    else {
      set({ open: [...e.open, { type: target, kind }] });
      setTarget('hand');
    }
    setPicked(null);
  };
  const allowed = (kind: Kind) => (target === 'flipped' ? rules.joker.indicatorKinds === 'playable' || kind < 27 : target === 'hand' ? canHold(e, kind, rules) : canOpen(e, { type: target, kind }, rules));
  const isJoker = (kind: Kind) => rules.joker.enabled && kind === e.flipped;
  const removeTile = (i: number) => {
    const hand = e.hand.filter((_, j) => j !== i);
    set({ hand, winning: e.winning !== null && hand.includes(e.winning) ? e.winning : null });
    setPicked(null);
  };
  const choose = (t: Target) => {
    if (t !== 'hand' && t !== 'flipped' && whole(t)) set({ open: [...e.open, { type: t, kind: kindsOfSet({ type: t, kind: 0 })[0]! }] });
    else setTarget(t);
  };
  const another = () => {
    const seat = SEATS.find((s) => s !== e.from && s !== e.seat && !taken.includes(s));
    if (seat === undefined || e.from === undefined) return;
    setOthers([...others, draft]);
    setE(blank({ seat, method: e.method, from: e.from, flipped: e.flipped }));
    setTarget('hand');
  };

  return (
    <div className="screen scorer">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onCancel}>Back</button>
        <h1>Who won?</h1>
        <span className="coach__note">Máno: {names[dealer]}</span>
      </header>
      <div className="scorer__form">
        <section className="panel">
          <h2>The win</h2>
          <div className="scorer__chips" role="group" aria-label="Winner">
            {SEATS.map((s) => <button key={s} className="btn btn--small" aria-pressed={e.seat === s} disabled={taken.includes(s) || (others.length > 0 && s === e.from)} onClick={() => setWho(s)}>{names[s]}</button>)}
          </div>
          <div className="scorer__chips" role="group" aria-label="How">
            {(Object.keys(HOW) as WinMethod[]).map((m) => <button key={m} className="btn btn--small" aria-pressed={e.method === m} disabled={others.length > 0} onClick={() => setHow(m)}>{HOW[m]}</button>)}
          </div>
          {needsFrom && (
            <div className="scorer__chips" role="group" aria-label="Whose tile">
              <span className="stats__small">Whose tile?</span>
              {SEATS.filter((s) => s !== e.seat).map((s) => <button key={s} className="btn btn--small" aria-pressed={e.from === s} disabled={others.length > 0} onClick={() => set({ from: s })}>{names[s]}</button>)}
            </div>
          )}
          <div className="scorer__chips" role="group" aria-label="Score by">
            <button className="btn btn--small" aria-pressed={by === 'tiles'} onClick={() => setBy('tiles')}>Enter the tiles</button>
            <button className="btn btn--small" aria-pressed={by === 'value'} onClick={() => setBy('value')}>We know the value</button>
          </div>
          {rules.scoring.doublesRule && <label className="row"><span>Doubles at the break</span><input type="checkbox" checked={doubles} onChange={(x) => setDoubles(x.target.checked)} /></label>}
          {by === 'value' && <label className="row"><span>Hand value in units</span><input type="number" inputMode="decimal" min={0.25} step={0.25} value={value} onChange={(x) => setValue(x.target.value)} /></label>}
          {by === 'tiles' && (
            <>
              <label className="row"><span>Flowers</span><input type="number" inputMode="numeric" min={0} max={36} value={e.flowers} onChange={(x) => set({ flowers: Math.max(0, Math.min(36, Math.round(Number(x.target.value)) || 0)) })} /></label>
              {e.method !== 'bisaklat' && <label className="row"><span>Won within the first {rules.scoring.quickWin.maxTableDiscards} discards</span><input type="checkbox" checked={e.early} onChange={(x) => set({ early: x.target.checked })} /></label>}
              {rules.scoring.table.ambitions.hardest.enabled && <label className="row"><span>Last copy: the other three were face up</span><input type="checkbox" checked={e.lastCopy} onChange={(x) => set({ lastCopy: x.target.checked })} /></label>}
            </>
          )}
        </section>

        {by === 'tiles' && (
          <section className="panel scorer__tiles">
            <h2>The hand</h2>
            <div className="scorer__chips" role="group" aria-label="Add to">
              {rules.joker.enabled && <button className="btn btn--small" aria-pressed={target === 'flipped'} onClick={() => setTarget('flipped')}>Flipped joker{e.flipped !== null ? `: ${kindName(e.flipped)}` : ''}</button>}
              <button className="btn btn--small" aria-pressed={target === 'hand'} onClick={() => setTarget('hand')}>In hand</button>
              {openTypes(rules).map((t) => <button key={t} className="btn btn--small" aria-pressed={target === t} disabled={whole(t) && !canOpen(e, { type: t, kind: 31 }, rules)} onClick={() => choose(t)}>{SET_NAME[t]}</button>)}
            </div>
            <p className="stats__small">{target === 'flipped' ? 'Tap the tile that was flipped as the joker.' : target === 'hand' ? 'Tap each tile still in the hand, the winning one too.' : target === 'chow' ? 'Tap the lowest tile of the chow.' : `Tap the tile of the ${SET_NAME[target].toLowerCase()}.`}</p>
            <div className="scorer__palette" role="group" aria-label="Tiles">
              {playable.map((kind) => (allowed(kind)
                ? <Tile key={kind} size="meld" kind={kind} joker={isJoker(kind)} label={`Add ${kindInfo(kind).name}`} onClick={() => tap(kind)} />
                : <Tile key={kind} size="meld" kind={kind} joker={isJoker(kind)} dim />))}
            </div>
            <div className="scorer__hand" role="group" aria-label={`Hand, ${e.hand.length} of ${tilesNeeded(e.open)} tiles`}>
              {e.open.map((s: OpenSet, i) => (
                <button key={`o${i}`} className="scorer__set" aria-label={`Take out ${SET_NAME[s.type].toLowerCase()} ${kindName(s.kind)}`} onClick={() => set({ open: e.open.filter((_, j) => j !== i) })}>
                  {kindsOfSet(s).map((kind, j) => <Tile key={j} size="meld" kind={kind} />)}
                </button>
              ))}
              {e.hand.map((kind, i) => <Tile key={i} size="meld" kind={kind} joker={isJoker(kind)} selected={picked === i} highlight={e.winning === kind && e.hand.indexOf(kind) === i} onClick={() => setPicked(picked === i ? null : i)} />)}
            </div>
            {picked !== null && e.hand[picked] !== undefined && (
              <div className="scorer__chips">
                <button className="btn btn--small btn--primary" onClick={() => { set({ winning: e.hand[picked]! }); setPicked(null); }}>This tile won</button>
                <button className="btn btn--small" onClick={() => removeTile(picked)}>Take it out</button>
              </div>
            )}
            {missing(e, rules, at) === null && e.winning !== null && <p className="stats__small">Winning tile: {kindName(e.winning)}.</p>}
          </section>
        )}

        <section className="panel" aria-live="polite">
          <h2>What it pays</h2>
          {problem ? <p className="stats__small">{problem}</p> : result && (
            <>
              {result.scores.map((s) => <Worth key={s.facts.seat} s={s} names={names} />)}
              <ul className="scorer__pays">{netOf(result.payments).map((n, s) => <li key={s}><span>{names[s]}</span><strong>{signedUnits(n)}</strong></li>)}</ul>
              <div className="coach__actions">
                {rules.claims.multipleWin === 'all' && e.method === 'discard' && others.length < 2 && <button className="btn btn--small" onClick={another}>Someone else won on it too</button>}
                <button className="btn btn--primary" onClick={() => onRecord([...others, draft], doubles)}>Record this hand</button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function Worth({ s, names }: { s: WinScore; names: string[] }) {
  const lines = [...s.ambitions.map((a) => [a.label, a.value] as const), ...(s.flowerBonus ? [['Flowers', s.flowerBonus] as const] : []), ...(s.dealerBonus ? [['Máno bonus', s.dealerBonus] as const] : [])];
  return (
    <>
      <p className="stats__best">{names[s.facts.seat]}: {units(s.handValue + s.flatValue)} <span className="stats__small">{METHOD_LABEL[s.facts.method]}{s.capped ? ', at the cap' : ''}</span></p>
      {lines.length > 0 && <p className="stats__small">{lines.map(([label, v]) => `${label} ${units(v)}`).join(' · ')}</p>}
    </>
  );
}

