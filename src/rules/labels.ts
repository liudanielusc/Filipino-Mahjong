// Display names and one-line explanations for every ambition and instant payout. Shared by the
// result screen, the scoring reference and the generated rules guide. Pure data.

import type { AmbitionId, InstantId } from './schema';

export interface Label {
  name: string;
  /** Filipino table term, when there is one. */
  term?: string;
  description: string;
}

export const AMBITION_LABELS: Record<AmbitionId, Label> = {
  base: { name: 'Win', term: 'Tódas / Búnot', description: 'Completing a legal hand.' },
  escalera: { name: 'Escalera', term: 'Escalera', description: 'Three chows making 1–9 in one suit.' },
  sietePares: { name: 'Seven pairs', term: 'Siete pares', description: 'Seven pairs plus one báhay.' },
  international: { name: 'International', description: 'Siete pares whose báhay is a pung.' },
  fullFlush: { name: 'Full flush', description: 'Every tile in the hand is from one suit.' },
  bisaklat: { name: 'Bisaklat', term: 'Bisaklat', description: "The máno's dealt hand is already complete." },
  quickWin: { name: 'Before the 5th', description: 'Winning before the fifth discard of the hand.' },
  allChow: { name: 'All chow', description: 'Every báhay is a chow.' },
  allPung: { name: 'All pung', description: 'Every báhay is a pung or kang.' },
  allUp: { name: 'All up', description: 'No melds were exposed or declared.' },
  allDown: { name: 'All down', description: 'All five báhay were exposed; the win completes the eye.' },
  single: { name: 'Single', description: 'The winning tile completes the eye.' },
  backToBack: { name: 'Back to back', description: 'Waiting on two pairs; the winning tile makes one a pung.' },
  paningit: { name: 'Paníngit', term: 'Paníngit', description: 'The winning tile fills the middle of a chow.' },
  edge: { name: 'Edge', description: 'The winning 3 or 7 completes 1-2-3 or 7-8-9.' },
  hardest: { name: 'Hardest', description: 'The winning tile was the last copy; the other three were face up.' },
  noFlowersAtWin: { name: 'No flowers', term: 'Sin flores', description: 'The winner never received a flower this hand.' },
  noJoker: { name: 'No joker', description: 'Winning without holding a joker.' },
};

export const INSTANT_LABELS: Record<InstantId, Label> = {
  kang: { name: 'Kang', term: 'Kang', description: 'Claiming a discard to complete four of a kind.' },
  secret: { name: 'Secret', term: 'Secret', description: 'Declaring four of a kind drawn yourself (concealed kang).' },
  sagasa: { name: 'Sagása', term: 'Sagása', description: 'Adding a drawn fourth tile to your exposed pung.' },
  thirteenFlowers: { name: 'Thirteen flowers', term: 'Trece flores', description: 'Collecting 13 flowers.' },
  noFlowersAtDeal: { name: 'No flowers at the deal', term: 'Sin flores', description: 'No flowers after the deal and replacements.' },
  oneFlowerAtDeal: { name: 'One flower at the deal', description: 'Exactly one flower after the deal and replacements.' },
  beauty: { name: 'Beauty', description: 'One of each dragon, declared on the first turn (Visayan).' },
  news: { name: 'NEWS', description: 'One of each wind, declared on the first turn (Visayan).' },
};
