import type { Rng } from './rng';

export type DiceRoll = readonly [number, number];

export const rollDice = (rng: Rng): DiceRoll => [rng.int(6) + 1, rng.int(6) + 1];
export const diceTotal = (roll: DiceRoll): number => roll[0] + roll[1];
export const isDoubles = (roll: DiceRoll): boolean => roll[0] === roll[1];
