// End-of-hand summary (docs/RULES.md §8.3): the winning hand grouped as scored, the winning tile,
// method, jokers and what they stood for, every ambition, each player's payment and the balances.

import type { HandSummary, MatchState, ScoreSummary } from '../../engine/match';
import { SEATS, type Seat } from '../../engine/seating';
import type { PairPart, SetPart } from '../../solver/solver';
import { INSTANT_LABELS } from '../../rules/labels';
import type { InstantId } from '../../rules/schema';
import { METHOD_LABEL, kindName, signedUnits, units } from '../format';
import { useSeatNames } from '../names';
import { Tile } from '../tiles/Tile';
import { useTiles } from '../table/pieces';

const WAIT_LABEL: Record<string, string> = {
  twoSided: 'two-sided wait', paningit: 'middle wait (paníngit)', edge: 'edge wait', single: 'single wait',
  backToBack: 'back-to-back wait', joker: 'won on a joker', none: '',
};

function Group({ kinds, jokers, winKind, jokerKind }: { kinds: (number | null)[]; jokers: boolean[]; winKind: number; jokerKind: number | undefined }) {
  return (
    <span className="result__group">
      {kinds.map((k, i) =>
        jokers[i] ? (
          <span key={i} className="result__joker">
            {/* show the physical joker tile, captioned with what it stood for */}
            <Tile size="meld" joker {...(jokerKind !== undefined ? { kind: jokerKind } : {})} label={`Joker as ${k !== null ? kindName(k) : 'any tile'}`} />
            <small>{k !== null ? `as ${kindName(k)}` : 'wild'}</small>
          </span>
        ) : (
          <Tile key={i} size="meld" kind={k!} highlight={k === winKind} />
        ),
      )}
    </span>
  );
}

/** Focus the main button for keyboard users without scrolling the summary away from its top. */
const focusNoScroll = (el: HTMLButtonElement | null) => el?.focus({ preventScroll: true });

const pairGroup =(p: PairPart): SetPart => ({ type: 'pung', kinds: [p.kind, p.kind], jokers: [0, 1].map((i) => i < p.jokers) });

function WinBlock({ match, sc, summary }: { match: MatchState; sc: ScoreSummary; summary: HandSummary }) {
  const { kind } = useTiles(match);
  const names = useSeatNames();
  const winKind = kind(sc.winningTile);
  const jokerKind = match.hand.joker.kind;
  const received = summary.payments.filter((p) => p.reason === 'win' && p.to === sc.seat);
  return (
    <div className="result__win">
      <h2>
        {names[sc.seat]} {sc.seat === 0 ? 'win' : 'wins'} — {METHOD_LABEL[sc.method]}
        {sc.from !== undefined && (
          <span className="result__from"> on {sc.from === 0 ? 'your' : `${names[sc.from]}’s`} {sc.method === 'robbedSagasa' ? 'sagása' : 'discard'}</span>
        )}
      </h2>
      <div className="result__hand" aria-label="Winning hand">
        {sc.reading.exposed.map((e, i) => (
          <span key={`e${i}`} className="result__group result__group--exposed">
            {e.kinds.map((k, j) => <Tile key={j} size="meld" kind={k} />)}
          </span>
        ))}
        {sc.reading.sets.map((s, i) => <Group key={`s${i}`} kinds={s.kinds} jokers={s.jokers} winKind={winKind} jokerKind={jokerKind} />)}
        {sc.reading.pairs.map((p, i) => {
          const g = pairGroup(p);
          return <Group key={`p${i}`} kinds={g.kinds} jokers={g.jokers} winKind={winKind} jokerKind={jokerKind} />;
        })}
      </div>
      <p className="result__line">
        Winning tile <Tile size="mini" kind={winKind} highlight /> {kindName(winKind)}
        {WAIT_LABEL[sc.wait] ? ` · ${WAIT_LABEL[sc.wait]}` : ''}
        {sc.jokersHeld > 0 ? ` · ${sc.jokersHeld} joker${sc.jokersHeld > 1 ? 's' : ''}` : ''}
      </p>
      <table className="result__table">
        <tbody>
          {sc.ambitions.map((a) => (
            <tr key={a.id}>
              <td>{a.label}</td>
              <td className="num">{a.flat ? '+' : ''}{units(a.value)}{a.flat ? ' flat' : ''}</td>
            </tr>
          ))}
          {sc.flowerBonus > 0 && (<tr><td>Flowers</td><td className="num">{units(sc.flowerBonus)}</td></tr>)}
          {sc.dealerBonus > 0 && (<tr><td>Máno bonus</td><td className="num">{units(sc.dealerBonus)}</td></tr>)}
          <tr className="result__total">
            <td>Hand value{sc.capped ? ' (capped)' : ''}</td>
            <td className="num">{units(sc.handValue)}</td>
          </tr>
        </tbody>
      </table>
      <ul className="result__payers">
        {received.map((p) => (
          <li key={p.from}>
            {names[p.from]} {p.from === 0 ? 'pay' : 'pays'} <strong>{units(p.amount)}</strong>
            {p.from === sc.from ? ' (discarder)' : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ResultModal({ match, onNext, onNewGame, onReview, newGameLabel = 'New game' }: { match: MatchState; /** a note instead of a button when someone else deals */ onNext: (() => void) | string; onNewGame: () => void; newGameLabel?: string; /** absent when the hand cannot be reviewed */ onReview?: () => void }) {
  const names = useSeatNames();
  const summary = match.history[match.history.length - 1];
  if (!summary || match.phase === 'playing') return null;
  const handNet = SEATS.map((s) => summary.payments.reduce((n, p) => n + (p.to === s ? p.amount : 0) - (p.from === s ? p.amount : 0), 0));
  const instants = summary.payments.filter((p) => p.reason !== 'win' && p.reason !== 'jaiAlai');
  const instantLines = [...new Set(instants.map((p) => `${p.to}|${p.reason}`))].map((k) => {
    const [to, reason] = k.split('|') as [string, InstantId];
    const total = instants.filter((p) => String(p.to) === to && p.reason === reason).reduce((n, p) => n + p.amount, 0);
    return `${names[Number(to) as Seat]}: ${INSTANT_LABELS[reason]?.name ?? reason} (+${units(total)})`;
  });
  const over = match.phase === 'matchOver';
  const ranking = [...SEATS].sort((a, b) => match.balances[b]! - match.balances[a]!);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="result-title">
      <div className="modal__card result">
        <h1 id="result-title" className="result__title">{over ? 'Game over' : summary.result.kind === 'draw' ? 'Draw — the wall ran out' : `Hand ${summary.handNumber}`}</h1>
        {summary.scores.map((sc) => <WinBlock key={sc.seat} match={match} sc={sc} summary={summary} />)}
        {instantLines.length > 0 && <p className="result__instants">Paid during the hand: {instantLines.join(' · ')}</p>}
        <table className="result__table result__balances">
          <thead>
            <tr><th>Player</th><th className="num">This hand</th><th className="num">Total</th></tr>
          </thead>
          <tbody>
            {(over ? ranking : SEATS).map((s) => (
              <tr key={s}>
                <td>{names[s]}</td>
                <td className={`num${handNet[s]! < 0 ? ' neg' : ''}`}>{signedUnits(handNet[s]!)}</td>
                <td className={`num${match.balances[s]! < 0 ? ' neg' : ''}`}>{units(match.balances[s]!)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="modal__actions">
          {onReview && <button className="btn btn--ghost" onClick={onReview}>Review my play</button>}
          {!over && typeof onNext === 'string' ? (
            <span className="result__wait" role="status">{onNext}</span>
          ) : (
            <button ref={focusNoScroll} className="btn btn--primary" onClick={over || typeof onNext === 'string' ? onNewGame : onNext}>
              {over ? newGameLabel : 'Next hand'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
