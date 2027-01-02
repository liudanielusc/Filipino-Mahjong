// Turns game-state changes into sound, haptics and screen-reader announcements. It compares each
// new match state with the previous one, so it works the same for live play and a resumed game.

import { useEffect, useRef, useState } from 'react';
import type { MatchState } from '../../engine/match';
import { buildTileSet } from '../../rules/tileset';
import { INSTANT_LABELS } from '../../rules/labels';
import { kindName, METHOD_LABEL } from '../format';
import { useSeatNames } from '../names';
import { HUMAN } from '../game/driver';
import { buzz } from './haptics';
import { type Cue, play } from './sound';

export function useFeedback(match: MatchState, sound: boolean): string {
  const names = useSeatNames();
  const prev = useRef<MatchState | null>(null);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    const before = prev.current;
    prev.current = match;
    if (!before || before === match) return;
    const tiles = buildTileSet(match.rules);
    const name = (t: number) => kindName(tiles.kindOf[t]!);
    const cues: Cue[] = [];
    const says: string[] = [];
    const h = match.hand;
    const b = before.hand;

    if (match.phase !== 'playing' && before.phase === 'playing') {
      const last = match.history.at(-1);
      if (last?.result.kind === 'win') {
        const human = last.result.wins.some((w) => w.seat === HUMAN);
        cues.push(human ? 'win' : 'lose');
        if (human) buzz('success');
        says.push(last.result.wins.map((w) => `${names[w.seat]} ${w.seat === HUMAN ? 'win' : 'wins'} by ${METHOD_LABEL[w.method]}`).join('. '));
      } else {
        cues.push('draw');
        says.push('The wall ran out. The hand is a draw.');
      }
    } else if (match.phase === 'playing' && h === b) {
      // nothing changed in the hand
    } else if (match.phase === 'playing') {
      if (h.tableDiscards > (before.phase === 'playing' ? b.tableDiscards : 0) && h.lastDiscard) {
        cues.push('discard');
        if (h.lastDiscard.seat !== HUMAN) says.push(`${names[h.lastDiscard.seat]} discarded ${name(h.lastDiscard.tile)}.`);
      }
      h.players.forEach((p, seat) => {
        const old = b.players[seat]!;
        if (before.phase === 'playing' && p.melds.length > old.melds.length) {
          cues.push('claim');
          const m = p.melds.at(-1)!;
          says.push(`${names[seat]}: ${m.type}${m.type === 'secret' ? '' : ` of ${name(m.tiles[0]!)}`}.`);
        }
      });
      if (before.phase === 'playing' && h.ledger.length > b.ledger.length) {
        const p = h.ledger.at(-1)!;
        cues.push('instant');
        if (p.reason !== 'win' && p.reason !== 'jaiAlai') says.push(`${names[p.to]} is paid for ${INSTANT_LABELS[p.reason].name}.`);
      }
      const myTurnNow = h.step === 'turn' && h.turn === HUMAN;
      const myTurnBefore = before.phase === 'playing' && b.step === 'turn' && b.turn === HUMAN;
      if (myTurnNow && !myTurnBefore) {
        cues.push('turn');
        buzz('light');
        says.push(h.drawnTile !== null && h.turnSource !== 'claim' ? `Your turn. You drew ${name(h.drawnTile)}.` : 'Your turn. Discard a tile.');
      }
      if (h.step === 'claims' && h.claim?.options[HUMAN] && !(b.step === 'claims' && b.claim?.options[HUMAN])) {
        buzz('light');
        says.push(`You can claim ${name(h.claim.tile)}.`);
      }
    }

    if (sound) for (const c of [...new Set(cues)]) play(c);
    if (says.length) setAnnouncement(says.join(' '));
  }, [match, sound, names]);

  return announcement;
}
