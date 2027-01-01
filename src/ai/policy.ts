// AI decisions (docs/ARCHITECTURE.md §7). The AI sees only its PlayerView and must return one of
// the legal actions the engine offered; the engine re-validates whatever it returns.
//
// Easy   — lowest shanten, ties and some slips chosen at random; claims anything that helps.
// Medium — shanten, then ukeire (live improving tiles); selective claims. Now and then (slip) it
//          plays one of its next-best discards instead of the best one (QA-11: keeps the three
//          levels clearly apart).
// Hard   — always the best discard, plus flush leanings and defence: estimates opponents'
//          readiness and discard danger, and folds (plays safe tiles) when it is far from ready
//          against a likely-ready table.

import type { Kind } from '../rules/catalog';
import type { RulesConfig } from '../rules/schema';
import type { TileId } from '../rules/tileset';
import { type Action, type HandState, type Meld, legalActions } from '../engine/hand';
import { type Rng, createRng } from '../engine/rng';
import type { Seat } from '../engine/seating';
import { type PlayerView, viewFor } from '../engine/view';
import { discardDanger, maxThreat } from './danger';
import { type AiCtx, type HandShape, makeCtx, shanten, shapeOf, ukeire, withoutKind } from './features';

export type Difficulty = 'easy' | 'medium' | 'hard';

interface Profile {
  useUkeire: boolean;
  useValue: boolean;
  useDefense: boolean;
  /** Chance of a slip: choosing among near-best discards at random. */
  slip: number;
  /** Claim only when it lowers shanten (true) or also when it keeps it level (false). */
  strictClaims: boolean;
}

const PROFILES: Record<Difficulty, Profile> = {
  easy: { useUkeire: false, useValue: false, useDefense: false, slip: 0.2, strictClaims: false },
  medium: { useUkeire: true, useValue: false, useDefense: false, slip: 0.3, strictClaims: true },
  hard: { useUkeire: true, useValue: true, useDefense: true, slip: 0, strictClaims: true },
};

export interface Decision {
  action: Action;
  /** Short reason, for debugging and the hint feature. */
  why: string;
}

export function decide(view: PlayerView, legal: readonly Action[], rules: RulesConfig, level: Difficulty, rng: Rng): Decision {
  if (legal.length === 0) throw new Error('decide() called with no legal actions');
  const win = legal.find((a) => a.type === 'selfDrawWin' || a.type === 'claimWin');
  if (win) return { action: win, why: 'win' };

  const profile = PROFILES[level];
  const ctx = makeCtx(view, rules);
  if (view.step === 'claims') return decideClaim(ctx, legal, profile, rng);
  return decideTurn(ctx, legal, profile, rng);
}

/** Convenience for the game driver: build the view and legal list, then decide. */
export function aiAction(state: HandState, rules: RulesConfig, seat: Seat, level: Difficulty, rng: Rng): Action {
  return decide(viewFor(state, seat), legalActions(state, rules, seat), rules, level, rng).action;
}

// ------------------------------------------------------------------ own turn

function decideTurn(ctx: AiCtx, legal: readonly Action[], profile: Profile, rng: Rng): Decision {
  const me = ctx.view.myHand;
  const current = shapeOf(ctx, me.concealed, me.melds);

  // Visayan specials and sagása pay at once and never hurt the shape.
  const instant = legal.find((a) => a.type === 'beauty' || a.type === 'news' || a.type === 'sagasa');
  if (instant) return { action: instant, why: instant.type };

  for (const a of legal) {
    if (a.type !== 'secret') continue;
    const after = shapeAfterSecret(current, a.kind);
    // compare with the best discard now vs. after the kang (it draws a gift, so equal is fine)
    if (!profile.strictClaims || shanten(ctx, after) <= bestDiscardShanten(ctx, current)) return { action: a, why: 'secret' };
  }

  const discards = legal.filter((a): a is Discard => a.type === 'discard');
  return { action: chooseDiscard(ctx, current, discards, profile, rng), why: 'discard' };
}

function shapeAfterSecret(h: HandShape, kind: Kind): HandShape {
  const counts = [...h.counts];
  counts[kind] = Math.max(0, counts[kind]! - 4);
  return { counts, jokers: h.jokers, melds: [...h.melds, { type: 'secret' }] };
}

function bestDiscardShanten(ctx: AiCtx, h: HandShape): number {
  let best = Infinity;
  for (let k = 0; k < h.counts.length; k++) if (h.counts[k]! > 0) best = Math.min(best, shanten(ctx, withoutKind(h, k)));
  return best;
}

export type Discard = Extract<Action, { type: 'discard' }>;
/** Stands for the jokers, which are only ever offered as a forced discard. */
export const JOKER = -1;

/** One kind the player could throw, and what it leaves. */
export interface Scored {
  action: Discard;
  kind: Kind;
  /** steps from ready after the discard */
  sh: number;
  /** unseen tiles that would then help; 0 when the profile does not count them */
  useful: number;
  /** 0..1, how likely it is to be someone's winning tile; 0 when the profile does not look */
  danger: number;
  score: number;
}

/** Every kind that could be thrown, best first. */
function scoreDiscards(ctx: AiCtx, h: HandShape, discards: readonly Discard[], profile: Profile): Scored[] {
  // one candidate per kind (jokers are their own group)
  const byKind = new Map<Kind, Discard>();
  for (const d of discards) {
    const key = ctx.view.jokerIds.includes(d.tile) ? JOKER : ctx.tiles.kindOf[d.tile]!;
    if (!byKind.has(key)) byKind.set(key, d);
  }

  const flushSuit = profile.useValue ? leaningSuit(ctx, h) : null;
  const threat = profile.useDefense ? maxThreat(ctx) : 0;
  const scored: Scored[] = [];
  for (const [kind, action] of byKind) {
    const after = kind === JOKER ? { ...h, jokers: h.jokers - 1 } : withoutKind(h, kind);
    const sh = shanten(ctx, after);
    const useful = profile.useUkeire ? ukeire(ctx, after, sh) : 0;
    const danger = profile.useDefense && kind !== JOKER ? discardDanger(ctx, kind) : 0;
    let score = -sh * 100 + useful;
    if (flushSuit !== null && kind >= 0 && kind < 27 && Math.floor(kind / 9) !== flushSuit) score += 12;
    if (profile.useDefense && threat > 0.4 && kind !== JOKER) {
      // Under Filipino payments a self-draw costs every loser 2H, the same as dealing in, so
      // folding rarely pays. Danger mostly breaks ties; a real fold is kept for hopeless hands.
      const hopeless = sh >= 3 && threat > 0.7;
      const weight = hopeless ? 400 : sh >= 2 ? 40 : sh === 1 ? 12 : 4;
      score -= danger * threat * weight;
    }
    scored.push({ action, kind, sh, useful, danger, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.kind - b.kind);
}

function chooseDiscard(ctx: AiCtx, h: HandShape, discards: readonly Discard[], profile: Profile, rng: Rng): Discard {
  const scored = scoreDiscards(ctx, h, discards, profile);
  const best = scored[0]!;
  if (profile.useUkeire) {
    if (profile.slip > 0 && rng.next() < profile.slip) {
      // a near miss: one of the next-best discards that keeps the same shanten
      const near = scored.slice(1, 4).filter((s) => s.sh === best.sh);
      if (near.length) return near[rng.int(near.length)]!.action;
    }
    return best.action;
  }
  // Easy: any tile that keeps the lowest shanten, and now and then one that does not
  const margin = rng.next() < profile.slip ? 1 : 0;
  const pool = scored.filter((s) => s.sh <= best.sh + margin);
  return pool[rng.int(pool.length)]!.action;
}

/** A suit holding at least 70% of the hand's suited tiles (and all exposed melds), if any. */
function leaningSuit(ctx: AiCtx, h: HandShape): number | null {
  const perSuit = [0, 1, 2].map((s) => h.counts.slice(s * 9, s * 9 + 9).reduce((a, b) => a + b, 0));
  const total = perSuit.reduce((a, b) => a + b, 0);
  const suit = perSuit.indexOf(Math.max(...perSuit));
  if (total === 0 || perSuit[suit]! / total < 0.7) return null;
  const meldSuits = ctx.view.myHand.melds.map((m) => Math.floor(ctx.tiles.kindOf[m.tiles[0]!]! / 9));
  return meldSuits.every((s) => s === suit) ? suit : null;
}

// ------------------------------------------------------------------ for the coach

/** How the hard player weighs each discard, from what this seat can see. Best first. */
export function weighDiscards(view: PlayerView, discards: readonly Discard[], rules: RulesConfig): { rows: Scored[]; threat: number } {
  const ctx = makeCtx(view, rules);
  return { rows: scoreDiscards(ctx, shapeOf(ctx, view.myHand.concealed, view.myHand.melds), discards, PROFILES.hard), threat: maxThreat(ctx) };
}

/** How the hard player weighs a claim: the step count as it stands, and after each pung, chow or kang on offer. */
export function weighClaims(view: PlayerView, legal: readonly Action[], rules: RulesConfig): { now: number; choice: Action; after: { action: Action; sh: number }[] } {
  const ctx = makeCtx(view, rules);
  const me = view.myHand;
  return {
    now: shanten(ctx, shapeOf(ctx, me.concealed, me.melds)),
    choice: decideClaim(ctx, legal, PROFILES.hard, NO_LUCK).action, // the hard profile makes no random choice
    after: legal.flatMap((action) => {
      const sh = shantenAfterClaim(ctx, action);
      return sh === null ? [] : [{ action, sh }];
    }),
  };
}
const NO_LUCK: Rng = createRng('coach');

// ------------------------------------------------------------------ claims

function decideClaim(ctx: AiCtx, legal: readonly Action[], profile: Profile, rng: Rng): Decision {
  const pass = legal.find((a) => a.type === 'pass')!;
  const claim = ctx.view.claim;
  if (!claim) return { action: pass, why: 'no claim' };
  const me = ctx.view.myHand;
  const now = shapeOf(ctx, me.concealed, me.melds);
  const shNow = shanten(ctx, now);

  let best: { action: Action; sh: number; uk: number } | null = null;
  for (const a of legal) {
    const after = shapeAfterClaim(ctx, a);
    if (!after) continue;
    const sh = claimShanten(ctx, a, after);
    const uk = profile.useUkeire ? bestDiscardUkeire(ctx, after, sh, a.type === 'kang') : 0;
    const helps = a.type === 'kang' ? sh <= shNow : sh < shNow || (!profile.strictClaims && sh === shNow && rng.next() < 0.5);
    if (!helps) continue;
    // Hard: don't break a promising concealed siete pares with a claim
    if (profile.useDefense && a.type !== 'kang' && me.melds.length === 0 && sieteParesIsBest(ctx, now)) continue;
    if (!best || sh < best.sh || (sh === best.sh && uk > best.uk)) best = { action: a, sh, uk };
  }
  return best ? { action: best.action, why: `claim ${best.action.type}` } : { action: pass, why: 'pass' };
}

/** The hand once the claim is made, or null for anything that is not a claim on offer with natural tiles. */
function shapeAfterClaim(ctx: AiCtx, a: Action): HandShape | null {
  const claim = ctx.view.claim;
  if (!claim || (a.type !== 'kang' && a.type !== 'pung' && a.type !== 'chow')) return null;
  const me = ctx.view.myHand;
  const used: TileId[] = a.type === 'chow' ? a.tiles : pickNaturals(ctx, me.concealed, ctx.tiles.kindOf[claim.tile]!, a.type === 'kang' ? 3 : 2);
  if (used.length === 0) return null;
  const meld: Pick<Meld, 'type'> = { type: a.type };
  return shapeOf(ctx, me.concealed.filter((t) => !used.includes(t)), [...me.melds, meld]);
}
/** After a pung or chow the player must discard; after a kang they draw a gift instead. */
const claimShanten = (ctx: AiCtx, a: Action, after: HandShape) => (a.type === 'kang' ? shanten(ctx, after) : bestDiscardShanten(ctx, after));
function shantenAfterClaim(ctx: AiCtx, a: Action): number | null {
  const after = shapeAfterClaim(ctx, a);
  return after && claimShanten(ctx, a, after);
}

/** Live improving tiles after the best discard (or, after a kang, with no discard). */
function bestDiscardUkeire(ctx: AiCtx, h: HandShape, sh: number, noDiscard: boolean): number {
  if (noDiscard) return ukeire(ctx, h, sh);
  let best = 0;
  for (let k = 0; k < h.counts.length; k++) {
    if (h.counts[k]! === 0) continue;
    const after = withoutKind(h, k);
    if (shanten(ctx, after) === sh) best = Math.max(best, ukeire(ctx, after, sh));
  }
  return best;
}

function pickNaturals(ctx: AiCtx, concealed: readonly TileId[], kind: Kind, n: number): TileId[] {
  const out = concealed.filter((t) => !ctx.view.jokerIds.includes(t) && ctx.tiles.kindOf[t] === kind).slice(0, n);
  return out.length === n ? out : [];
}

function sieteParesIsBest(ctx: AiCtx, h: HandShape): boolean {
  const pairs = h.counts.filter((c) => c >= 2).length;
  return ctx.rules.sietePares.enabled && pairs >= 5;
}
