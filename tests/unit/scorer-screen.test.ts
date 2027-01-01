// What the score sheet says, rendered without a browser. Taps are covered by the end-to-end journey J24.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PINOY_STANDARD, VISAYAN } from '../../src/rules/presets';
import { customizeRules } from '../../src/rules/merge';
import { addInstant, newGame, record, stateOf } from '../../src/scorer/game';
import { ScorerScreen } from '../../src/ui/scorer/ScorerScreen';
import { WinForm } from '../../src/ui/scorer/WinForm';

const noop = () => undefined;
const html = (g: ReturnType<typeof newGame> | null) => renderToStaticMarkup(createElement(ScorerScreen, { game: g, customPresets: [], onChange: noop, onBack: noop }));
const form = (g: ReturnType<typeof newGame>) => renderToStaticMarkup(createElement(WinForm, { game: g, state: stateOf(g), onRecord: noop, onCancel: noop }));

describe('score sheet', () => {
  it('starts by asking who plays and by which rules', () => {
    const out = html(null);
    expect(out).toContain('First máno');
    expect(out).toContain('Visayan (Bisaya)');
  });
  it('shows the score, the máno, what was paid and every hand', () => {
    let g = newGame(['Ana', 'Ben', 'Cora', 'Dado'], PINOY_STANDARD, 0);
    g = record(g, [{ agreed: { seat: 1, method: 'discard', from: 2, value: 7 } }]);
    g = addInstant(g, { reason: 'secret', to: 3 });
    const out = html(g);
    expect(out).toContain('Hand 2');
    expect(out).toContain('Ben, tódas on Cora: 1¾');
    expect(out).toContain('Paid so far in this hand: Dado, secret');
    expect(out).not.toMatch(/NaN|undefined/);
  });
  it('offers the tiles and sets that the table plays', () => {
    const std = form(newGame([], PINOY_STANDARD, 0)), vis = form(newGame([], customizeRules(VISAYAN, { joker: { enabled: false } }), 0));
    expect(std).toContain('Flipped joker');
    expect(std).not.toContain('Red Dragon');
    expect(vis).toContain('Add Red Dragon');
    expect(vis).toContain('Beauty');
    expect(vis).not.toContain('Flipped joker');
  });
});
