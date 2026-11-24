import type { InstantId } from '../rules/schema';
import type { Seat } from './seating';

export type PaymentReason = InstantId | 'win' | 'jaiAlai';

/** One transfer between two players, in quarter-units. */
export interface Payment {
  from: Seat;
  to: Seat;
  amount: number;
  reason: PaymentReason;
}
