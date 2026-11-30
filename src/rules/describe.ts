// Human-readable rules generated from a RulesConfig. The in-game Rules Guide, Joker Rules screen and
// Scoring Reference render these sections, so the text always matches what the engine enforces.

import { AMBITION_LABELS, INSTANT_LABELS } from './labels';
import type { AmbitionId, InstantId, RulesConfig } from './schema';
import { formatUnits } from './scoringTables';
import { buildTileSet } from './tileset';

export interface RuleSection {
  id: 'tiles' | 'hand' | 'turns' | 'kongs' | 'jokers' | 'scoring' | 'instants' | 'dealer';
  title: string;
  items: string[];
}

const u = (q: number) => `${formatUnits(q)} unit${q === 4 ? '' : 's'}`;
const times = (n: number) => `${n}×`;

export function describeJokers(rules: RulesConfig): RuleSection {
  const j = rules.joker;
  if (!j.enabled) return { id: 'jokers', title: 'Jokers', items: ['This table plays without jokers.'] };
  const items = [
    j.revealTiming === 'afterFlowers'
      ? 'After the flowers are replaced, the máno rolls the dice, counts that many stacks from the flower-wall end and turns the top tile face up.'
      : 'Right after the deal, before flowers are replaced, the máno rolls the dice and turns up a tile from the flower-wall end.',
    `${j.indicatorKinds === 'suited' ? 'Only a suited tile can be the joker' : 'Any playable tile can be the joker'}; anything else is skipped${j.flippedFlowersToDealer ? ', and flowers turned up on the way go to the máno' : ''}.`,
    j.liveCopies === 3
      ? 'The turned-up tile stays out of play. The other 3 copies of that tile are jokers.'
      : 'All 4 copies of the turned-up tile are jokers, including the one left face up in the wall.',
    `A joker can stand for any ${j.substitutes === 'suited' ? 'suited tile' : 'playable tile, including winds and dragons'}, including its own tile.`,
    j.allowInClaims ? 'Jokers may be used to claim a discard for a chow, pung or kang.' : 'Jokers can never be used to claim a discard: chow, pung and kang claims need real tiles.',
    j.allowInSecretKang ? 'A secret kang may include jokers.' : 'A secret kang needs four real tiles.',
    j.allowInDiscardWin ? 'Jokers count when you win on a discard (tódas).' : 'When you win on a discard, jokers only count as their own tile.',
    rules.sietePares.enabled ? (j.allowInSietePares ? 'Jokers can fill pairs in siete pares.' : 'In siete pares, jokers only count as their own tile.') : '',
    j.discard === 'forbidden' ? 'Jokers cannot be discarded.' : j.discard === 'allowedDead' ? 'A discarded joker is dead: nobody may claim it.' : 'Jokers may be discarded and claimed like any tile.',
    'A joker you draw is kept in your hand; it is not replaced like a flower.',
    j.voidsWaitBonuses ? 'Holding a joker cancels the waiting bonuses (single, back to back, paníngit, edge, hardest).' : '',
    j.exchange === 'onOwnTurn' ? 'On your turn you may swap the real tile for an exposed joker.' : '',
  ];
  return { id: 'jokers', title: 'Jokers', items: items.filter(Boolean) };
}

export function describeRules(rules: RulesConfig): RuleSection[] {
  const tiles = buildTileSet(rules);
  const t = rules.tiles;
  const sections: RuleSection[] = [];

  sections.push({
    id: 'tiles',
    title: 'Tiles',
    items: [
      `${tiles.size} tiles. The suited tiles (characters, dots, bamboo) are played${t.honors === 'playable' ? ', and so are the winds and dragons' : ''}.`,
      t.honors === 'flower'
        ? `Winds, dragons${t.includeFlowers ? ', flowers' : ''}${t.includeSeasons ? ' and seasons' : ''} are all flowers: ${tiles.flowerCount} bonus tiles, set aside and replaced from the flower wall.`
        : `Only ${tiles.flowerCount} bonus tiles (flowers and seasons) are set aside and replaced.`,
    ],
  });

  const sp = rules.sietePares;
  sections.push({
    id: 'hand',
    title: 'Winning hand',
    items: [
      'Hold 16 tiles and win with 17: five báhay (chow, pung or kang) plus an eye (pair). The máno starts with 17.',
      sp.enabled ? `Siete pares: seven pairs plus one ${sp.setType === 'pung' ? 'pung' : 'báhay (chow or pung)'}.${sp.quadAsTwoPairs === 'concealedUndeclared' ? ' Four of a kind held concealed counts as two pairs.' : ''}` : 'Siete pares is not played.',
      rules.scoring.minHandValue > 0 ? `A win must be worth at least ${u(rules.scoring.minHandValue)}, not counting the máno bonus.` : 'There is no minimum hand.',
      ...(rules.visayan.beauty ? ['Beauty: one of each dragon, declared on your first turn.'] : []),
      ...(rules.visayan.news ? ['NEWS: one of each wind, declared on your first turn (takes a gift tile).'] : []),
    ],
  });

  sections.push({
    id: 'turns',
    title: 'Turns and claims',
    items: [
      'Play runs counter-clockwise: draw, then discard. Flowers and jokers cannot be discarded' + (rules.joker.enabled && rules.joker.discard !== 'forbidden' ? ' (except jokers at this table)' : '') + '.',
      'Pung or kang: claim any player\'s discard with two (or three) matching tiles.',
      'Chow: only from the player on your left.',
      'A discard can be claimed for a pair only to win.',
      `Priority: win, then kang or pung, then chow. ${rules.claims.multipleWin === 'headBump' ? 'If two players can win, the one next in turn takes it.' : 'Everyone who can win on the discard wins.'}`,
    ],
  });

  sections.push({
    id: 'kongs',
    title: 'Kang, secret and sagása',
    items: [
      'Every four-of-a-kind takes an extra "gift" tile from the flower wall.',
      `Secret: four of a kind you drew yourself, laid face down. Sagása: adding a drawn fourth tile to your exposed pung${rules.kang.addFromDiscard ? ' (a discard may also be added)' : ''}.`,
      rules.kang.robAdded ? 'A player who wins on the tile being added may rob the sagása.' : 'A sagása cannot be robbed.',
      rules.kang.claimedPaidBy === 'all' ? 'Kang payouts are paid by all three other players.' : 'A claimed kang is paid only by the discarder.',
    ],
  });

  sections.push(describeJokers(rules));

  const sc = rules.scoring;
  const ambitions = (Object.keys(sc.table.ambitions) as AmbitionId[])
    .filter((id) => sc.table.ambitions[id].enabled && sc.table.ambitions[id].value > 0)
    .map((id) => {
      const e = sc.table.ambitions[id];
      const l = AMBITION_LABELS[id];
      return `${l.name}${l.term && l.term !== l.name ? ` (${l.term})` : ''}: ${id === 'base' ? '' : '+'}${u(e.value)}${e.flat ? ' flat' : ''} — ${l.description}`;
    });
  sections.push({
    id: 'scoring',
    title: `Scoring — ${sc.table.name}`,
    items: [
      ...ambitions,
      `Tódas (win on a discard): the discarder pays ${times(sc.discardWinDiscarderMultiplier)} the hand value, the others ${times(sc.discardWinOthersMultiplier)}.`,
      `Búnot (self-draw): every player pays ${times(sc.selfDrawMultiplier)} the hand value.`,
      ...(sc.doublesRule ? ['Doubles rolled at the break double every payment that hand.'] : []),
      ...(sc.perFlower > 0 ? [`Each flower held by the winner adds ${u(sc.perFlower)}.`] : []),
      ...(sc.cap !== null ? [`Hand value is capped at ${u(sc.cap)}.`] : []),
      ...(rules.dealer.bonus > 0 || rules.dealer.streakBonus > 0
        ? [`The máno wins or pays ${u(rules.dealer.bonus)} extra${rules.dealer.streakBonus > 0 ? ` plus ${u(rules.dealer.streakBonus)} per streak hand` : ''}.`]
        : []),
    ],
  });

  const instants = (Object.keys(sc.table.instants) as InstantId[])
    .filter((id) => sc.table.instants[id].enabled && sc.table.instants[id].value > 0)
    .filter((id) => (id === 'beauty' ? rules.visayan.beauty : id === 'news' ? rules.visayan.news : true))
    .filter((id) => id !== 'thirteenFlowers' || tiles.flowerCount >= 13)
    .map((id) => `${INSTANT_LABELS[id].name}: ${u(sc.table.instants[id].value)} from each player — ${INSTANT_LABELS[id].description}`);
  sections.push({ id: 'instants', title: 'Paid immediately', items: instants.length ? instants : ['No instant payouts at this table.'] });

  const d = rules.dealer;
  const len = { east: 'One wind round (East)', eastSouth: 'East and South rounds', full: 'All four wind rounds', hands: `${rules.match.hands} hands`, jaiAlai: `Jai alai: first to ${rules.jaiAlai.target} markers` }[rules.match.length];
  sections.push({
    id: 'dealer',
    title: 'Máno and game length',
    items: [
      d.retainOnWin ? 'The máno keeps the deal after winning.' : 'The deal always moves on after a hand.',
      d.rotation === 'counterclockwise' ? 'Otherwise the deal passes to the right.' : 'Otherwise the winner deals next.',
      d.retainOnDraw ? 'After a draw the máno keeps the deal.' : 'After a draw the deal passes on.',
      `Game length: ${len}.`,
      ...(rules.jaiAlai.sidePot && rules.match.length !== 'jaiAlai' ? [`Jai alai bonus: the first player to ${rules.jaiAlai.target} markers scores ${u(rules.jaiAlai.potValue)} from each player.`] : []),
    ],
  });
  return sections;
}
