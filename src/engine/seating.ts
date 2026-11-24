// Seats, turn order and winds.
// Seats are fixed screen positions in turn order: 0 = you (bottom), 1 = right, 2 = top, 3 = left.
// Play runs counter-clockwise seen from above, so the next player is always on your right and
// your chow source (the previous player) is on your left.

import type { SeatIndex } from '../rules/schema';

export type Seat = SeatIndex;
export type Wind = 0 | 1 | 2 | 3; // East, South, West, North

export const SEATS: readonly Seat[] = [0, 1, 2, 3];
export const WIND_NAMES = ['East', 'South', 'West', 'North'] as const;
export const WIND_GLYPHS = ['東', '南', '西', '北'] as const;
export const SEAT_POSITIONS = ['bottom', 'right', 'top', 'left'] as const;

export const nextSeat = (s: Seat): Seat => ((s + 1) % 4) as Seat;
export const prevSeat = (s: Seat): Seat => ((s + 3) % 4) as Seat;

/** How many turns after `from` the seat `to` plays (0 = same seat). */
export const turnDistance = (from: Seat, to: Seat): number => (to - from + 4) % 4;

/** Seat wind (自風): the máno is East; the others follow in turn order. */
export const seatWind = (seat: Seat, dealer: Seat): Wind => turnDistance(dealer, seat) as Wind;

export const seatWinds = (dealer: Seat): Wind[] => SEATS.map((s) => seatWind(s, dealer));

/** The seat that holds a given wind this hand. */
export const seatOfWind = (wind: Wind, dealer: Seat): Seat => ((dealer + wind) % 4) as Seat;

/** The only seat allowed to chow `discarder`'s tile. */
export const chowClaimant = (discarder: Seat): Seat => nextSeat(discarder);

/** Seats after `from` in turn order, excluding `from`. */
export const seatsAfter = (from: Seat): Seat[] => [1, 2, 3].map((d) => ((from + d) % 4) as Seat);
