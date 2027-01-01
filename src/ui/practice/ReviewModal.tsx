// The coach's review of the hand that just ended.

import { type Review, keyPoints } from '../../coach/review';
import type { MatchState } from '../../engine/match';
import { buildTileSet } from '../../rules/tileset';
import { kindName } from '../format';
import { Tile } from '../tiles/Tile';
import { tilesOf } from './Position';
import { claimWhy, discardWhy, summaryText } from './words';

export function ReviewModal({ review, match, onClose, onPractice }: { review: Review; match: MatchState; onClose: () => void; onPractice: () => void }) {
  const points = keyPoints(review), more = review.points.length - points.length;
  const kindOf = buildTileSet(match.rules).kindOf;
  const name = (t: number) => kindName(kindOf[t]!);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="review-title">
      <div className="modal__card review">
        <h1 id="review-title">Hand review</h1>
        <p>{summaryText(review)}</p>
        {points.length === 0 && review.decisions > 0 && <p>Nothing to change: no choice cost you much.</p>}
        <ol className="review__list">
          {points.map((p, i) => (
            <li key={i}>
              {p.kind === 'missedWin' && <><h2>Turn {p.turn}: a win you passed</h2><p>You could have won here{p.selfDraw ? ' with the tile you drew' : ''}.</p></>}
              {p.kind === 'claim' && (
                <>
                  <h2>Turn {p.turn}: a claim</h2>
                  <p className="review__pair"><Tile size="meld" kind={kindOf[p.tile]!} highlight /> {claimWhy(p, name)}</p>
                </>
              )}
              {p.kind === 'discard' && (() => {
                const { hand, kind, isJoker } = tilesOf(p.view, match.rules);
                return (
                  <>
                    <h2>Turn {p.turn}: a discard</h2>
                    <div className="review__hand">{hand.map((t) => <Tile key={t} size="meld" kind={kind(t)} joker={isJoker(t)} highlight={t === p.better} dim={t === p.tile} />)}</div>
                    <p className="review__pair">You <Tile size="meld" kind={kind(p.tile)} joker={isJoker(p.tile)} /> Coach <Tile size="meld" kind={kind(p.better)} joker={isJoker(p.better)} highlight /></p>
                    <p>{discardWhy(p, name)}</p>
                  </>
                );
              })()}
            </li>
          ))}
        </ol>
        {more > 0 && <p className="review__note">{more} smaller {more === 1 ? 'point is' : 'points are'} not shown.</p>}
        {review.dealtIn && <p className="review__note">Your last discard gave away the winning tile. That alone does not make it a mistake.</p>}
        <p className="review__note">The coach plays like a Hard opponent and sees only what you could see.</p>
        <div className="modal__actions">
          <button className="btn btn--ghost" onClick={onPractice}>Practice</button>
          <button ref={(el) => el?.focus({ preventScroll: true })} className="btn btn--primary" onClick={onClose}>Back to the result</button>
        </div>
      </div>
    </div>
  );
}
