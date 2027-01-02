// Ask the coach about any hand, entered tile by tile. Nothing here is saved.

import { useMemo, useState } from 'react';
import { type Answer, EMPTY_QUESTION, type Question, ask, canLay, canPut } from '../../coach/ask';
import type { CustomPreset } from '../../persistence/presets';
import { type Kind, kindInfo } from '../../rules/catalog';
import { PRESETS } from '../../rules/presets';
import { buildTileSet } from '../../rules/tileset';
import { type OpenType, kindsOfSet, openTypes, tilesNeeded } from '../../scorer/win';
import { kindName, units } from '../format';
import { Tile } from '../tiles/Tile';

type Target = 'flipped' | 'hand' | 'thrown' | 'seen' | OpenType;
const SET_NAME: Record<OpenType, string> = { chow: 'Open chow', pung: 'Open pung', kang: 'Kang', secret: 'Secret', sagasa: 'Sagása', beauty: 'Beauty', news: 'NEWS' };
const whole = (t: Target) => t === 'beauty' || t === 'news';
const pct = (x: number) => (x > 0 && x < 0.01 ? 'under 1%' : `${Math.round(x * 100)}%`);
const n = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;
const away = (s: number) => (s <= 0 ? 'ready to win' : `${n(s, 'step')} from ready`);

export function AskScreen({ customPresets, onBack, start = EMPTY_QUESTION }: { customPresets: CustomPreset[]; onBack: () => void; start?: Question }) {
  const all = [...PRESETS, ...customPresets.map((c) => c.rules)];
  const [rulesId, setRulesId] = useState(all[0]!.id);
  const rules = all.find((r) => r.id === rulesId) ?? all[0]!;
  const [q, setQ] = useState<Question>(start);
  const [target, setTarget] = useState<Target>(rules.joker.enabled && start.flipped === null ? 'flipped' : 'hand');
  const set = (p: Partial<Question>) => setQ((x) => ({ ...x, ...p }));
  const playable = useMemo(() => buildTileSet(rules).playableKinds, [rules]);
  const answer = useMemo(() => ask(q, rules), [q, rules]);
  const need = tilesNeeded(q.open);
  const isJoker = (k: Kind) => rules.joker.enabled && k === q.flipped;
  const asked = target === 'thrown' || q.thrown !== null;

  const allowed = (k: Kind) => (target === 'flipped' ? rules.joker.indicatorKinds === 'playable' || k < 27 : target === 'hand' || target === 'thrown' || target === 'seen' ? canPut(q, rules, target, k) : canLay(q, rules, { type: target, kind: k }));
  const tap = (k: Kind) => {
    if (target === 'flipped') set({ flipped: k });
    else if (target === 'hand') set({ hand: [...q.hand, k].sort((a, b) => a - b) });
    else if (target === 'seen') set({ seen: [...q.seen, k].sort((a, b) => a - b) });
    else if (target === 'thrown') set({ thrown: { kind: k, left: q.thrown?.left ?? false } });
    else set({ open: [...q.open, { type: target, kind: k }] });
    if (target !== 'seen') setTarget('hand');
  };
  const choose = (t: Target) => {
    if (whole(t)) set({ open: [...q.open, { type: t as OpenType, kind: kindsOfSet({ type: t as OpenType, kind: 0 })[0]! }] });
    else setTarget(t);
  };
  const chip = (t: Target, label: string, disabled = false) => <button key={t} className="btn btn--small" aria-pressed={target === t} disabled={disabled} onClick={() => choose(t)}>{label}</button>;
  const changeRules = (id: string) => {
    setRulesId(id);
    setQ(EMPTY_QUESTION); // another table has other tiles and another joker
    setTarget(all.find((r) => r.id === id)!.joker.enabled ? 'flipped' : 'hand');
  };

  return (
    <div className="screen scorer coach">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onBack}>Back</button>
        <h1>Ask the coach</h1>
        <button className="btn btn--ghost btn--small ask__clear" onClick={() => { setQ(EMPTY_QUESTION); setTarget(rules.joker.enabled ? 'flipped' : 'hand'); }}>Clear</button>
      </header>
      <div className="scorer__form">
        <section className="panel" aria-live="polite">
          <h2>The coach says</h2>
          <Says a={answer} {...(q.thrown ? { thrown: q.thrown.kind } : {})} isJoker={isJoker} onThrow={(k) => set({ hand: q.hand.filter((_, i) => i !== q.hand.lastIndexOf(k)), seen: [...q.seen, k].sort((a, b) => a - b) })} />
          <label className="row"><span>Rules</span><select value={rulesId} onChange={(e) => changeRules(e.target.value)}>{all.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        </section>
        <section className="panel scorer__tiles">
          <h2>The hand</h2>
          <div className="scorer__chips" role="group" aria-label="Add to">
            {rules.joker.enabled && chip('flipped', `Flipped joker${q.flipped !== null ? `: ${kindName(q.flipped)}` : ''}`)}
            {chip('hand', 'In hand')}
            {openTypes(rules).map((t) => chip(t, SET_NAME[t], whole(t) && !canLay(q, rules, { type: t, kind: 31 })))}
            {chip('thrown', 'Just thrown')}
            {chip('seen', 'Already out')}
          </div>
          <p className="stats__small">{target === 'flipped' ? 'Tap the tile that was flipped as the joker.' : target === 'hand' ? `Tap the tiles in the hand: ${need - 1} while waiting, ${need} when it is time to throw.` : target === 'thrown' ? 'Tap the tile someone just threw.' : target === 'seen' ? 'Tap tiles that are on the table, as many as you remember. They cannot help you any more.' : target === 'chow' ? 'Tap the lowest tile of the chow.' : `Tap the tile of the ${SET_NAME[target].toLowerCase()}.`}</p>
          <div className="scorer__palette" role="group" aria-label="Tiles">
            {playable.map((k) => (allowed(k) ? <Tile key={k} size="meld" kind={k} joker={isJoker(k)} label={`Add ${kindInfo(k).name}`} onClick={() => tap(k)} /> : <Tile key={k} size="meld" kind={k} joker={isJoker(k)} dim />))}
          </div>
          <div className="scorer__hand" role="group" aria-label={`Hand, ${q.hand.length} tiles`}>
            {q.open.map((s, i) => (
              <button key={`o${i}`} className="scorer__set" aria-label={`Take out ${SET_NAME[s.type].toLowerCase()} ${kindName(s.kind)}`} onClick={() => set({ open: q.open.filter((_, j) => j !== i) })}>
                {kindsOfSet(s).map((k, j) => <Tile key={j} size="meld" kind={k} />)}
              </button>
            ))}
            {q.hand.map((k, i) => <Tile key={i} size="meld" kind={k} joker={isJoker(k)} label={`Take out ${kindInfo(k).name}`} onClick={() => set({ hand: q.hand.filter((_, j) => j !== i) })} />)}
            {!q.hand.length && !q.open.length && <small>Tiles you tap appear here. Tap one to take it out.</small>}
          </div>
          {asked && q.thrown && (
            <div className="scorer__chips">
              <span className="stats__small">Thrown: {kindName(q.thrown.kind)}, by the player</span>
              <button className="btn btn--small" aria-pressed={q.thrown.left} onClick={() => set({ thrown: { ...q.thrown!, left: true } })}>on your left</button>
              <button className="btn btn--small" aria-pressed={!q.thrown.left} onClick={() => set({ thrown: { ...q.thrown!, left: false } })}>somewhere else</button>
              <button className="btn btn--small btn--ghost" onClick={() => set({ thrown: null })}>Take it out</button>
            </div>
          )}
          {q.seen.length > 0 && (
            <div className="seen__tiles" role="group" aria-label="Already out">
              <small>Already out:</small>
              {q.seen.map((k, i) => <Tile key={i} size="pond" kind={k} label={`Take out ${kindInfo(k).name}`} onClick={() => set({ seen: q.seen.filter((_, j) => j !== i) })} />)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

const CLAIM = { pung: 'Take the pung.', chow: 'Take the chow', kang: 'Take the kang.', win: 'Tódas! That tile wins.', pass: 'Let it go.' } as const;

/** The answer in words, with the tiles it is about. */
export function Says({ a, thrown, isJoker, onThrow }: { a: Answer; thrown?: Kind; isJoker: (k: Kind) => boolean; onThrow: (k: Kind) => void }) {
  if (a.is === 'unfinished') return <p className="stats__small">{a.say}</p>;
  if (a.is === 'won') return <p className="stats__best">This hand is complete. <span className="stats__small">{a.worth === null ? 'It is worth less than this table’s minimum.' : `Drawn yourself it is worth up to ${units(a.worth)}, before flowers and the máno.`}</span></p>;
  if (a.is === 'claim') {
    return (
      <>
        <p className="stats__best">{CLAIM[a.choice]}{a.choice === 'chow' && ` with ${a.with.map(kindName).join(' and ')}.`}</p>
        {a.choice === 'pass' && <p className="stats__small">{thrown !== undefined ? `${kindName(thrown)} brings you no closer: ` : ''}you are {away(a.now)}, and a claim shows part of your hand.</p>}
        {(a.choice === 'pung' || a.choice === 'chow' || a.choice === 'kang') && <p className="stats__small">You are {away(a.now)}. Taking it leaves you {away(a.after)}.</p>}
      </>
    );
  }
  if (a.is === 'throw') {
    const [best, ...rest] = a.options;
    if (!best) return null;
    return (
      <>
        <p className="stats__best">Throw {kindName(best.kind)}.</p>
        <p className="stats__small">It leaves you {away(best.away)}, with {n(best.useful, 'unseen tile')} that {best.away === 0 ? (best.useful === 1 ? 'wins' : 'win') : best.useful === 1 ? 'helps' : 'help'}.</p>
        <button className="btn btn--small btn--primary" onClick={() => onThrow(best.kind)}>Throw it and see what I wait for</button>
        <table className="stats__table ask__table" aria-label="Other tiles to throw">
          <thead><tr><th>Or throw</th><th>Then you are</th><th className="num">Useful tiles</th></tr></thead>
          <tbody>{rest.slice(0, 4).map((o) => <tr key={o.kind}><td>{kindName(o.kind)}</td><td>{away(o.away)}</td><td className="num">{o.useful}</td></tr>)}</tbody>
        </table>
      </>
    );
  }
  const pays = a.tiles.some((t) => t.drawn !== null || t.claimed !== null);
  const dead = a.away === 0 && !pays;
  return (
    <>
      <p className="stats__best">{a.away <= 0 ? 'You are ready.' : `You are ${away(a.away)}.`} <span className="stats__small">{n(a.left, 'unseen tile')} {a.away <= 0 ? (a.left === 1 ? 'wins' : 'win') : a.left === 1 ? 'helps' : 'help'}, out of {a.unseen}.</span></p>
      <p className="stats__small">Your next draw is one of them {pct(a.next)} of the time, and one of your next five {pct(a.five)}.</p>
      {dead && <p className="stats__small">None of them would be worth this table’s minimum, so change the hand.</p>}
      {a.away <= 0 ? (
        <table className="stats__table ask__table" aria-label="What wins">
          <thead><tr><th>Waiting for</th><th className="num">Left</th><th className="num">If you draw it</th><th className="num">If it is thrown</th></tr></thead>
          <tbody>{a.tiles.map((t) => <tr key={t.kind}><td>{kindName(t.kind)}{isJoker(t.kind) ? ', the joker' : ''}</td><td className="num">{t.left}</td><td className="num">{t.drawn === null ? 'no win' : units(t.drawn)}</td><td className="num">{t.claimed === null ? 'no win' : units(t.claimed)}</td></tr>)}</tbody>
        </table>
      ) : (
        <div className="seen__tiles" role="group" aria-label="Tiles that help">{a.tiles.filter((t) => t.left > 0).map((t) => <span key={t.kind} className="ask__help"><Tile size="pond" kind={t.kind} joker={isJoker(t.kind)} /><small>{t.left}</small></span>)}</div>
      )}
      {a.away <= 0 && <p className="stats__small">What the hand counts for, before flowers, the máno and any doubling.</p>}
    </>
  );
}
