export * from './types';
export { legalActions, claimOptions, actionKey } from './legal';
export { apply, type ApplyResult } from './reducer';
export { startHand } from './start';
export { ctxFor, effectiveSize, canWin, handInput } from './query';

import type { RulesConfig } from '../../rules/schema';
import { SEATS, type Seat } from '../seating';
import { legalActions } from './legal';
import type { HandState } from './types';

/** Seats that must act before the hand can move on (the turn player, or open claimants). */
export function seatsToAct(s: HandState, rules: RulesConfig): Seat[] {
  return SEATS.filter((seat) => legalActions(s, rules, seat).length > 0);
}
