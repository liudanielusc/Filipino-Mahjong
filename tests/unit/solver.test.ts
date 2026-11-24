import { describe, expect, it } from 'vitest';
import { type ExposedSummary, type SolverRules, isWinningHand, waitingKinds, winningReadings } from '../../src/solver/solver';
import { parseKinds } from '../../src/engine/notation';

const RULES: SolverRules = {
  scope: 'suited',
  sietePares: { enabled: true, setType: 'any', quadAsTwoPairs: 'concealedUndeclared', maxExposedMelds: 1 },
  jokersInSietePares: true,
};
const withSP = (o: Partial<SolverRules['sietePares']>, extra: Partial<SolverRules> = {}): SolverRules => ({
  ...RULES,
  ...extra,
  sietePares: { ...RULES.sietePares, ...o },
});
const exp = (type: ExposedSummary['type'], tiles: string): ExposedSummary => ({ type, kinds: parseKinds(tiles) });
const win = (n: string, jokers = 0, exposed: ExposedSummary[] = [], rules = RULES, jokerKind?: number) =>
  isWinningHand({ naturals: parseKinds(n), jokers, exposed, ...(jokerKind !== undefined ? { jokerKind } : {}) }, rules);

describe('standard hands (5 báhay + eye)', () => {
  it('accepts real decompositions', () => {
    expect(win('123m 456m 789m 123p 456p 77s')).toBe(true);
    expect(win('111m 222m 333m 444p 555p 66s')).toBe(true);
    expect(win('11122233344455m 55m')).toBe(false); // 16 tiles
    expect(win('111222333444555m 66m')).toBe(true); // pure one-suit pungs
    expect(win('123456789m 123p 345s 99p')).toBe(true); // escalera shape
  });

  it('rejects hands that only have the right tile count', () => {
    expect(win('123m 456m 789m 123p 457p 77s')).toBe(false);
    expect(win('124m 456m 789m 123p 456p 77s')).toBe(false);
    expect(win('123m 456m 789m 123p 456p 7s 8s')).toBe(false);
    expect(win('123m 456m 789m 123p 456p 77s 1s')).toBe(false); // 18
  });

  it('never chows across suits or with honors', () => {
    expect(win('891m 456m 789m 123p 456p 77s'.replace('891m', '89m 1p'))).toBe(false);
    expect(win('123z 456m 789m 123p 456p 77s')).toBe(false);
    expect(win('111z 456m 789m 123p 456p 77s')).toBe(true); // a pung of honors is still a set (Visayan)
  });

  it('counts exposed melds as báhay', () => {
    expect(win('789m 123p 456p 77s', 0, [exp('pung', '111s'), exp('chow', '234s')])).toBe(true);
    expect(win('77s', 0, ['111s', '222s', '333s', '444s', '555s'].map((t) => exp('pung', t)))).toBe(true);
    expect(win('123p 77s', 0, ['111s', '222s', '333s', '444s'].map((t) => exp('kang', `${t}${t[0]}s`)))).toBe(true);
    expect(win('123m 456m 789m 123p 77s', 0, [exp('pung', '111s'), exp('pung', '222s')])).toBe(false); // too many tiles
  });
});

describe('jokers', () => {
  it('fill sets and the eye', () => {
    expect(win('123m 456m 789m 123p 45p 7s', 2)).toBe(true); // J = 6p (or 3p) and the 7s eye partner
    expect(win('123m 456m 789m 123p 456p 7s', 1)).toBe(true);
    expect(win('123m 456m 789m 123p 456p', 2)).toBe(true); // joker pair as the eye
    expect(win('123m 456m 789m 123p 77s', 3)).toBe(true); // three jokers as a whole set
    expect(win('13m 456m 789m 123p 456p 77s', 1)).toBe(true); // J = 2m
    expect(win('1m 456m 789m 123p 456p 77s', 2)).toBe(true); // J J = 2m 3m
  });

  it('cannot fix a hand that is too far away', () => {
    expect(win('159m 456m 789m 123p 456p 7s', 1)).toBe(false);
    expect(win('1m 5m 9m 456m 789m 123p 77s', 3)).toBe(false); // each loose tile needs two jokers
  });

  it('respect the substitution scope', () => {
    const honorHand = '111m 456m 789m 123p 456p 1z';
    expect(win(honorHand, 1)).toBe(false); // suited-only jokers cannot pair the East wind
    expect(win(honorHand, 1, [], { ...RULES, scope: 'playable' })).toBe(true);
  });

  it('report what each joker stood for', () => {
    const rs = winningReadings({ naturals: parseKinds('123m 456m 789m 123p 456p'), jokers: 2, exposed: [] }, RULES);
    expect(rs.some((r) => r.pairs[0]!.kind === null && r.pairs[0]!.jokers === 2)).toBe(true);
    const chowFill = winningReadings({ naturals: parseKinds('13m 456m 789m 123p 456p 77s'), jokers: 1, exposed: [] }, RULES);
    expect(chowFill.some((r) => r.sets.some((s) => s.type === 'chow' && s.kinds[1] === 1 && s.jokers[1]))).toBe(true);
  });
});

describe('siete pares (7 pairs + 1 báhay)', () => {
  it('accepts a chow or a pung as the báhay by default', () => {
    expect(win('11m 33m 55m 77m 99m 22p 44p 678s')).toBe(true);
    expect(win('11m 33m 55m 77m 99m 22p 44p 666s')).toBe(true);
  });

  it('"pung only" rejects the chow form', () => {
    expect(win('11m 33m 55m 77m 99m 22p 44p 678s', 0, [], withSP({ setType: 'pung' }))).toBe(false);
    expect(win('11m 33m 55m 77m 99m 22p 44p 666s', 0, [], withSP({ setType: 'pung' }))).toBe(true);
  });

  it('can count four of a kind as two pairs', () => {
    expect(win('1111m 55m 77m 99m 22p 44p 678s')).toBe(true);
    expect(win('1111m 55m 77m 99m 22p 44p 678s', 0, [], withSP({ quadAsTwoPairs: 'never' }))).toBe(false);
  });

  it('uses at most one exposed meld, as the báhay', () => {
    expect(win('11m 33m 55m 77m 99m 22p 44p', 0, [exp('pung', '666s')])).toBe(true);
    expect(win('11m 33m 55m 77m 99m 22p 44p', 0, [exp('chow', '678s')], withSP({ setType: 'pung' }))).toBe(false);
    expect(win('11m 33m 55m 77m 99m 22p 44p', 0, [exp('kang', '6666s')])).toBe(true);
    expect(win('11m 33m 55m 77m 99m 22p', 0, [exp('pung', '666s'), exp('pung', '777s')])).toBe(false);
  });

  it('jokers fill pairs unless the table forbids them in siete pares', () => {
    expect(win('11m 33m 55m 77m 99m 22p 4p 678s', 1)).toBe(true);
    const noJ = withSP({}, { jokersInSietePares: false });
    expect(win('11m 33m 55m 77m 99m 22p 4p 678s', 1, [], noJ, parseKinds('9s')[0])).toBe(false);
    expect(win('11m 33m 55m 77m 99m 22p 4p 678s', 1, [], noJ, parseKinds('4p')[0])).toBe(true); // joker as its natural 4p
  });

  it('is off when disabled', () => {
    expect(win('11m 33m 55m 77m 99m 22p 44p 678s', 0, [], withSP({ enabled: false }))).toBe(false);
  });
});

describe('readings and waits', () => {
  it('returns every distinct decomposition', () => {
    const rs = winningReadings({ naturals: parseKinds('111222333m 456p 789p 55s'), jokers: 0, exposed: [] }, RULES);
    const shapes = rs.map((r) => r.sets.filter((s) => s.type === 'pung').length).sort();
    expect(shapes).toEqual([0, 3]); // three pungs, or three 123m chows
  });

  it('finds the winning tiles of a ready hand', () => {
    const suited = Array.from({ length: 27 }, (_, i) => i);
    const ready = (n: string, j = 0) => waitingKinds({ naturals: parseKinds(n), jokers: j, exposed: [] }, RULES, suited);
    expect(ready('123m 456m 789m 123s 46p 99s')).toEqual(parseKinds('5p'));
    expect(ready('123m 456m 789m 123s 45p 99s')).toEqual(parseKinds('3p 6p'));
    expect(ready('123m 456m 789m 123s 44p 99s')).toEqual(parseKinds('4p 9s'));
    expect(ready('11m 33m 55m 77m 99m 22p 44p 67s')).toEqual(parseKinds('5s 8s'));
    expect(ready('123m 456m 789m 123s 456p 9s').length).toBe(1); // single wait
    expect(ready('123m 456m 789m 123s 456p', 1).length).toBe(27); // joker + any tile is an eye
  });
});
