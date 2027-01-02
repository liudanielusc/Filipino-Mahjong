// The mandatory user journeys (QA Phase 6). Long journeys run on the iPhone 14 and iPhone SE
// projects; short scripted ones on every project.
import { expect, test } from '@playwright/test';
import { acceptDialogs, playUntil, rackLabels, resultVisible, setSelect, startDefaultGame } from './helpers';
import { APP_NAME } from '../../src/brand';

const LONG = ['iphone-14', 'iphone-se'];
const longOnly = (name: string) => test.skip(!LONG.includes(name), 'long journey runs on iPhone 14 and SE only');

test.describe('first launch and navigation', () => {
  test('J1 a new user sees the menu, the tutorial and empty statistics', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: APP_NAME })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Continue/ })).toHaveCount(0);
    await expect(page.getByText(/New to Filipino mahjong\? Start with How to play/)).toBeVisible(); // QA-15
    await page.getByRole('button', { name: 'How to play' }).click();
    await expect(page.getByRole('heading', { name: 'The table' })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Statistics' }).click();
    await expect(page.getByText('Play a hand and your statistics will appear here.')).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Rules' }).click();
    await expect(page.getByRole('heading', { name: 'Pinoy Standard' })).toBeVisible();
    await page.getByRole('button', { name: 'Back to the table' }).click();
  });
});

test.describe('damaged storage', () => {
  test('J21 corrupted saves and settings are discarded safely on launch', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded')) return; // only before the first load
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('pinoy-mahjong.session.v1', '{"version":1,"match":{"phase":"playing","hand":{"players":[]}}}');
      localStorage.setItem('pinoy-mahjong.settings.v1', 'not json');
      localStorage.setItem('pinoy-mahjong.stats.v1', '{"version":1,"games":null}');
      localStorage.setItem('pinoy-mahjong.practice.v1', '{"v":1,"mistakes":[{"id":1}],"daily":7}');
      localStorage.setItem('pinoy-mahjong.presets.v1', '[{"broken":true}]');
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: APP_NAME })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Continue/ })).toHaveCount(0); // the damaged game is not offered
    expect(await page.evaluate(() => localStorage.getItem('pinoy-mahjong.session.v1'))).toBeNull(); // and was removed
    await page.getByRole('button', { name: 'Statistics' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'New game' }).click();
    await page.getByRole('button', { name: 'Start game' }).click();
    await expect(page.locator('.rack .tile').first()).toBeVisible(); // a fresh game starts normally
    expect(errors).toEqual([]);
  });
});

test.describe('scripted positions (every project)', () => {
  test('J5 the user wins by self-draw', async ({ page }) => {
    await page.goto('/?scenario=selfDraw');
    await page.getByRole('button', { name: 'Búnot!' }).click();
    await expect(page.locator('.result h2')).toContainText('You win — Búnot');
    await expect(page.getByText('Hand value')).toBeVisible();
  });

  test('J6 the user wins on a discard', async ({ page }) => {
    await page.goto('/?scenario=discardWin');
    await page.getByRole('button', { name: 'Tódas!' }).click();
    await expect(page.locator('.result h2')).toContainText('You win — Tódas');
    await expect(page.locator('.result__payers')).toContainText('Lola Nena pays');
    await expect(page.locator('.result__payers')).toContainText('(discarder)');
  });

  test('J7 an AI opponent wins', async ({ page }) => {
    await page.goto('/?scenario=aiWin');
    await expect(page.locator('.result h2')).toContainText('Lola Nena wins — Búnot');
  });

  test('J8 the wall runs out: exhaustive draw', async ({ page }) => {
    await page.goto('/?scenario=exhaust');
    const tile = page.locator('.rack button.tile').first();
    await tile.click();
    await tile.click();
    await expect(page.locator('.modal .result__title')).toHaveText('Draw — the wall ran out');
  });

  for (const [scenario, button, meldType] of [['chow', 'Chow', 'chow'], ['pung', 'Pung', 'pung'], ['kang', 'Kang', 'kang'], ['secret', 'Secret', 'secret']] as const) {
    test(`J9 the user makes a ${meldType}`, async ({ page }) => {
      await page.goto(`/?scenario=${scenario}`);
      await page.locator('.actions button', { hasText: button }).first().click();
      await expect(page.locator(`.me .meld--${meldType}`)).toBeVisible();
      await expect(page.locator('.actions__status')).toHaveText(/Tap a tile/);
    });
  }

  test('J10 an illegal move is prevented: a joker cannot be discarded', async ({ page }) => {
    await page.goto('/?scenario=joker');
    const joker = page.locator('.rack button.tile--joker');
    await expect(joker).toHaveClass(/tile--dim/);
    const before = await rackLabels(page);
    await joker.click();
    await joker.click();
    await expect(page.getByRole('button', { name: /^Discard/ })).toHaveCount(0);
    expect(await rackLabels(page)).toHaveLength(before.length);
    await expect(page.locator('.toast')).toHaveCount(0); // no raw engine error (QA-04)
  });

  test('J17 the result screen explains the score', async ({ page }) => {
    await page.goto('/?scenario=selfDraw');
    await page.getByRole('button', { name: 'Búnot!' }).click();
    const result = page.locator('.result');
    await expect(result.locator('.result__hand')).toBeVisible();
    await expect(result).toContainText('Winning tile');
    await expect(result.locator('.result__balances')).toContainText('Total');
    await expect(result.locator('.result__payers li')).toHaveCount(3);
  });
});

test.describe('full games', () => {
  test('J2/J4/J18/J20 a beginner plays a whole match, sees the final result and starts again', async ({ page }, info) => {
    longOnly(info.project.name);
    acceptDialogs(page);
    await page.goto('/?seed=e2e-full');
    await page.getByRole('button', { name: 'New game' }).click();
    test.setTimeout(360_000);
    await setSelect(page, 'Length', 'hands');
    await setSelect(page, 'Hands', '4');
    await setSelect(page, 'Game speed', 'fast');
    await page.getByRole('button', { name: 'Start game' }).click();
    for (let hand = 1; hand <= 4; hand++) {
      await playUntil(page, resultVisible(page));
      const title = (await page.locator('.modal .result__title').textContent()) ?? '';
      if (title === 'Game over') break;
      await page.getByRole('button', { name: 'Next hand' }).click();
    }
    await expect(page.locator('.modal .result__title')).toHaveText('Game over');
    await page.locator('.modal').getByRole('button', { name: 'New game' }).click();
    await expect(page.getByRole('heading', { name: 'New game' })).toBeVisible();
    // statistics recorded the match
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Statistics' }).click();
    await expect(page.locator('.kpi', { hasText: 'Games completed' })).toContainText('1');
  });

  test('J13/J14/J15 pause to the menu, resume, then close and reopen the app', async ({ page }, info) => {
    longOnly(info.project.name);
    await startDefaultGame(page, 'e2e-resume');
    await playUntil(page, async () => (await page.locator('.actions__status', { hasText: 'Tap a tile' }).count()) > 0 || (await resultVisible(page)()));
    const rack = await rackLabels(page);
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByText(/New to Filipino mahjong/)).toHaveCount(0); // hint only before the first game
    await page.getByRole('button', { name: /^Continue/ }).click();
    expect(await rackLabels(page)).toEqual(rack);
    await page.reload();
    await page.getByRole('button', { name: /^Continue/ }).click();
    expect(await rackLabels(page)).toEqual(rack);
  });

  test('J11/J12 the user changes rules and difficulty, then starts a game', async ({ page }) => {
    await page.goto('/?seed=e2e-rules');
    await page.getByRole('button', { name: 'New game' }).click();
    await page.getByRole('checkbox', { name: 'Play with a joker' }).uncheck();
    await page.getByRole('button', { name: 'Hard' }).click();
    await page.getByRole('button', { name: 'Start game' }).click();
    await expect(page.locator('.dial')).not.toContainText('Joker');
    await expect(page.locator('.seat-badge__level')).toHaveText(['Hard', 'Hard', 'Hard']);
  });

  test('J22 a long-game house rule is flagged, and a player can always leave or restart a match', async ({ page }) => {
    acceptDialogs(page);
    await page.goto('/?seed=e2e-longgame');
    await page.getByRole('button', { name: 'New game' }).click();
    const warning = page.getByText(/many hands end in a draw/);
    await expect(warning).toHaveCount(0);
    // QA-30: selects drop the native look, or WebKit (iOS) draws them light under light text
    expect(await page.getByRole('combobox', { name: 'Minimum hand' }).evaluate((e) => getComputedStyle(e).appearance)).toBe('none');
    await setSelect(page, 'Minimum hand', '8'); // 2 units: above a plain win
    await expect(warning).toBeVisible(); // QA-27: shown before the game starts
    await expect(page.getByRole('button', { name: 'Start game' })).toBeEnabled(); // a warning, not an error
    await page.getByRole('button', { name: 'Start game' }).click();
    await expect(page.locator('.rack .tile').first()).toBeVisible();
    // leave mid-match, then restart with a fresh game (the replace prompt is accepted)
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('button', { name: /^Continue/ })).toBeVisible();
    await page.getByRole('button', { name: 'New game' }).click();
    await setSelect(page, 'Minimum hand', '0');
    await expect(warning).toHaveCount(0);
    await page.getByRole('button', { name: 'Start game' }).click();
    await expect(page.locator('.rack .tile').first()).toBeVisible();
  });

  test('J23 after a hand the player reads the review, then plays a daily problem', async ({ page }, info) => {
    longOnly(info.project.name);
    await startDefaultGame(page, 'e2e-review');
    await playUntil(page, resultVisible(page));
    await page.getByRole('button', { name: 'Review my play' }).click();
    const review = page.getByRole('dialog', { name: 'Hand review' });
    await expect(review).toContainText(/You and the coach agreed on|You had no choices/);
    await review.getByRole('button', { name: 'Practice' }).click();
    await expect(page.getByRole('heading', { name: 'Practice' })).toBeVisible();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('heading', { name: /Problem 1 of/ })).toBeVisible({ timeout: 60_000 });
    const tile = page.locator('.coach__rack button.tile:not(.tile--dim)').first();
    await tile.click();
    await tile.click();
    await expect(page.locator('.coach__answer')).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByRole('heading', { name: /Problem 2 of/ })).toBeVisible();
    await page.getByRole('button', { name: 'Stop' }).click();
    await expect(page.getByText(/^1 of \d done/)).toBeVisible();
    await page.reload(); // kept on the device
    await page.getByRole('button', { name: 'Practice' }).click();
    await expect(page.getByText(/^1 of \d done/)).toBeVisible();
  });

  test('J24 a real game is scored tile by tile, kept, and taken back', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Score a real game' }).click();
    await page.getByLabel('Player 1', { exact: true }).fill('Ana');
    await page.getByLabel('Rules').selectOption('classicNoJoker');
    await page.getByRole('button', { name: 'Start scoring' }).click();
    await page.getByRole('button', { name: 'Kang, secret, flowers' }).click();
    await page.getByRole('button', { name: /^Secret/ }).click();
    await expect(page.getByRole('region', { name: 'Ana' })).toContainText('+1½');
    await page.getByRole('button', { name: 'Someone won' }).click();
    await page.getByRole('group', { name: 'Winner' }).getByRole('button', { name: 'Ana' }).click();
    await page.getByRole('button', { name: 'Búnot: drew it' }).click();
    const tiles = [...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${n} Characters`), ...Array<string>(3).fill('1 Dots'), ...[1, 2, 3, 5, 5].map((n) => `${n} Bamboo`)];
    for (const t of tiles) await page.getByRole('button', { name: `Add ${t}` }).click();
    await expect(page.getByText('Tap the winning tile.')).toBeVisible();
    await page.getByRole('group', { name: /^Hand, 17 of 17/ }).getByRole('button', { name: '1 Bamboo' }).click();
    await page.getByRole('button', { name: 'This tile won' }).click();
    await expect(page.getByText(/Escalera ½/)).toBeVisible();
    await page.getByRole('button', { name: 'Record this hand' }).click();
    // 1 for the win, ½ escalera, ¼ all up, ¼ no flowers: 2, twice from each of three, and the secret's 1½
    await expect(page.getByRole('region', { name: 'Ana' })).toContainText('+13½');
    await expect(page.getByRole('region', { name: 'Ana' })).toContainText('Máno, 1 kept');
    await page.reload(); // kept on the device
    await page.getByRole('button', { name: 'Your real game’s score' }).click();
    await expect(page.getByRole('region', { name: 'Ana' })).toContainText('+13½');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('region', { name: 'Ana' })).toContainText('+1½');
    await page.getByRole('button', { name: 'End the game' }).click();
    await expect(page.getByText('Player 2 gives Ana')).toBeVisible();
    await page.getByRole('button', { name: 'Finish and clear the sheet' }).click();
    await expect(page.getByRole('heading', { name: 'Score a real game' })).toBeVisible();
  });

  test('J25 any hand can be put to the coach: what it waits for, a thrown tile, and what to throw', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Practice' }).click();
    await page.getByRole('button', { name: 'Ask the coach' }).click();
    await page.getByLabel('Rules').selectOption('classicNoJoker');
    const add = async (t: string) => page.getByRole('button', { name: `Add ${t}` }).click();
    for (const t of [...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${n} Characters`), '2 Dots', '3 Dots', '4 Dots', '6 Bamboo', '7 Bamboo', '9 Dots', '9 Dots']) await add(t);
    await expect(page.getByText('You are ready.')).toBeVisible();
    await expect(page.getByRole('table', { name: 'What wins' }).getByRole('row')).toHaveCount(3);
    await page.getByRole('button', { name: 'Just thrown' }).click();
    await add('8 Bamboo');
    await expect(page.getByText('Tódas! That tile wins.')).toBeVisible();
    await page.getByRole('button', { name: 'Take it out', exact: true }).click();
    await add('1 Bamboo');
    await expect(page.getByText('Throw 1 Bamboo.')).toBeVisible();
    await page.getByRole('button', { name: 'Throw it and see what I wait for' }).click();
    await expect(page.getByText('You are ready.')).toBeVisible();
  });

  test('J26 a tournament night: seats for eight, one table typed in and one scored by hand, then the finals', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Score a real game' }).click();
    await page.getByRole('button', { name: 'Tournament night' }).click();
    await page.getByLabel('One name on each line').fill('Ana\nBen\nCora\nDado\nEli\nFe\nGio');
    await expect(page.getByRole('button', { name: 'Draw the seats' })).toBeDisabled();
    await page.getByLabel('One name on each line').fill('Ana\nBen\nCora\nDado\nEli\nFe\nGio\nHana');
    await page.getByLabel('Rounds').selectOption('2');
    await page.getByRole('button', { name: 'Draw the seats' }).click();
    const one = page.getByRole('region', { name: 'Table 1' }), two = page.getByRole('region', { name: 'Table 2' });
    const typeIn = async (table: typeof one) => {
      await table.getByRole('button', { name: 'Enter the scores' }).click();
      const boxes = page.getByRole('textbox');
      await boxes.nth(0).fill('10');
      await boxes.nth(1).fill('-3.5');
      await boxes.nth(2).fill('-2');
      await page.getByRole('button', { name: 'Save the scores' }).click();
    };
    await typeIn(one);
    await expect(one).toContainText('−4½');
    await two.getByRole('button', { name: 'Score hand by hand' }).click();
    await page.getByRole('button', { name: 'Kang, secret, flowers' }).click();
    await page.getByRole('button', { name: /^Secret/ }).click();
    await page.reload(); // kept on the device, mid-hand
    await page.getByRole('button', { name: 'Your tournament night' }).click();
    await two.getByRole('button', { name: /^Score sheet/ }).click();
    await page.getByRole('button', { name: 'End the game' }).click();
    await page.getByRole('button', { name: 'Use these scores' }).click();
    await page.getByRole('button', { name: 'Seat the finals' }).click();
    await expect(page.getByText('table 1 plays for first place')).toBeVisible();
    await typeIn(one);
    await typeIn(two);
    await expect(page.getByText(/wins the night|share first place/)).toBeVisible();
    await expect(page.getByRole('table', { name: 'Standings' }).getByRole('row')).toHaveCount(9);
    await page.getByRole('button', { name: 'End the night' }).click();
    await page.getByRole('button', { name: 'Clear the night' }).click();
    await expect(page.getByRole('heading', { name: 'Tournament night' })).toBeVisible();
  });

  test('J16 sound and motion settings persist', async ({ page }) => {
    await startDefaultGame(page, 'e2e-sound');
    await page.getByRole('button', { name: 'Sound on' }).click();
    await expect(page.getByRole('button', { name: 'Sound off' })).toBeVisible();
    await page.getByRole('button', { name: 'New game' }).click();
    await setSelect(page, 'Animation', 'reduced');
    await expect(page.locator('.app')).toHaveClass(/reduce-motion/);
    await page.reload();
    await page.getByRole('button', { name: 'New game' }).click();
    await expect(page.locator('.app')).toHaveClass(/reduce-motion/);
    await expect(page.getByRole('checkbox', { name: 'Sound' })).not.toBeChecked();
  });

  test('J19 the game makes no network requests and keeps working offline', async ({ page, context }, info) => {
    longOnly(info.project.name);
    const external: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith('http://localhost')) external.push(r.url());
    });
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(`${m.text()} ${m.location().url}`));
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`));
    await page.goto('/?seed=e2e-offline');
    await context.setOffline(true);
    await page.getByRole('button', { name: 'New game' }).click();
    await page.getByRole('button', { name: 'Start game' }).click();
    await playUntil(page, resultVisible(page));
    expect(external.filter((u) => !u.startsWith('data:'))).toEqual([]);
    // the production build ships a strict CSP; a whole hand must run without a single violation or error
    await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });
});
