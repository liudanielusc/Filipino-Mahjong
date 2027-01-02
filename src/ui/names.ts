// Who sits where. Solo games use the three computer relatives; a shared table provides the real names.
import { createContext, useContext } from 'react';
import { SEAT_NAMES } from './format';

export const SeatNames = createContext<readonly string[]>(SEAT_NAMES);
/** Names by seat as seen on this screen; seat 0 is always "You". */
export const useSeatNames = (): readonly string[] => useContext(SeatNames);
