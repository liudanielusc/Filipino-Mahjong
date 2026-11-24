// Instant payouts (docs/RULES.md §8.1): paid the moment an event happens, never at the hand's end.

import type { InstantId, RulesConfig } from '../rules/schema';
import { SEATS, type Seat } from './seating';
import type { Payment } from './types';

/** Payments for `reason` to `to`. By default each other seat pays; `payers` narrows that. */
export function instantPayments(rules: RulesConfig, reason: InstantId, to: Seat, doubles: boolean, payers?: readonly Seat[]): Payment[] {
  const entry = rules.scoring.table.instants[reason];
  if (!entry.enabled || entry.value <= 0) return [];
  const amount = entry.value * (doubles ? 2 : 1);
  return (payers ?? SEATS).filter((s) => s !== to).map((from) => ({ from, to, amount, reason }));
}
