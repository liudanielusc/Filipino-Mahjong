// Raw captures for the App Store pictures, one set per project (size and safe areas in playwright.store.config.ts). scripts/store/frame.mjs
// puts each into its picture with the headline from store/store.json.
// Only the winning hand is a scripted deal, so its result screen shows a full score breakdown.
import { mkdirSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { acceptDialogs, playUntil, resultVisible } from '../e2e/helpers';
import { APP_NAME } from '../../src/brand';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEED = env.STORE_SEED ?? 'store-1';


const humanTurn = (page: Page) => async () => (await page.locator('.actions__status', { hasText: 'Tap a tile' }).count()) > 0;
const discardsOnTable = (page: Page) => page.locator('.pond .tile').count();

test('store screenshots', async ({ page }, info) => {
  const SAFE = String(info.project.metadata.safe);
  const OUT = `store/raw/${info.project.name}`;
  const shot = async (p: Page, name: string) => {
    mkdirSync(OUT, { recursive: true });
    await p.waitForTimeout(600); // let animations settle
    await p.screenshot({ path: `${OUT}/${name}.png` });
  };
  acceptDialogs(page);

  // 1. Home screen
  await page.goto(`/?safe=${SAFE}&seed=${SEED}`);
  await expect(page.getByRole('heading', { name: APP_NAME })).toBeVisible();

  // 2. Tutorial
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.getByRole('heading', { name: 'The table' })).toBeVisible();
  for (let i = 0; i < 20 && (await page.getByRole('heading', { name: 'Discarding' }).count()) === 0; i++) {
    await page.getByRole('button', { name: 'Next' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Discarding' })).toBeVisible(); // a hands-on practice lesson
  await shot(page, '08-tutorial');
  await page.getByRole('button', { name: 'Close' }).click();

  // 3. Setup with house rules
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible();
  await shot(page, '06-house-rules');

  // 4. Mid-hand table: the player's turn after a few rounds of discards, one tile lifted
  await page.getByRole('combobox', { name: 'Game speed' }).selectOption('fast');
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('.rack .tile').first()).toBeVisible();
  await playUntil(page, async () => (await humanTurn(page)()) && (await discardsOnTable(page)) >= 14);
  await page.locator('.rack button.tile:not(.tile--dim)').nth(3).click();
  await shot(page, '01-table');
  await page.locator('.rack button.tile:not(.tile--dim)').nth(3).click(); // discard it

  // 5. A claim prompt (chow / pung / kang / win offered on a discard)
  const claimOffered = async () =>
    (await page.locator('.actions--claim button', { hasText: /Chow|Pung|Kang|Tódas/ }).count()) > 0;
  for (let hand = 0; hand < 4; hand++) {
    await playUntil(page, async () => (await claimOffered()) || (await resultVisible(page)()));
    if (await claimOffered()) break;
    await page.locator('.modal').getByRole('button', { name: 'Next hand' }).click(); // none this hand: play on
  }
  expect(await claimOffered()).toBe(true);
  await shot(page, '07-claim');

  // 6. A winning hand's result with the score breakdown. A seeded scripted deal, so the player wins
  //    (escalera, all chow, búnot); the result screen is the real one.
  await page.goto(`/?safe=${SAFE}&scenario=selfDraw`);
  await page.getByRole('button', { name: 'Búnot!' }).click();
  await expect(page.locator('.result h2')).toContainText('You win');
  await shot(page, '04-winning-hand');

  // 7. Score a real game: a winning hand entered tile by tile, then the sheet
  const add = async (t: string) => page.getByRole('button', { name: `Add ${t}` }).click();
  const run = (suit: string, ns: number[]) => ns.map((n) => `${n} ${suit}`);
  await page.goto(`/?safe=${SAFE}`);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`/?safe=${SAFE}`);
  await page.getByRole('button', { name: 'Score a real game' }).click();
  for (const [k, name] of ['Lola Nena', 'Tito Ben', 'Ate Joy', 'Kuya Jun'].entries()) await page.getByLabel(`Player ${k + 1}`, { exact: true }).fill(name);
  await page.getByLabel('Rules').selectOption('classicNoJoker');
  await page.getByRole('button', { name: 'Start scoring' }).click();
  await page.getByRole('button', { name: 'Someone won' }).click();
  await page.getByRole('group', { name: 'Winner' }).getByRole('button', { name: 'Lola Nena' }).click();
  await page.getByRole('button', { name: 'Búnot: drew it' }).click();
  for (const t of [...run('Characters', [1, 2, 3, 4, 5, 6, 7, 8, 9]), ...Array<string>(3).fill('1 Dots'), ...run('Bamboo', [1, 2, 3, 5, 5])]) await add(t);
  await page.getByRole('group', { name: /^Hand, 17 of 17/ }).getByRole('button', { name: '1 Bamboo' }).click();
  await page.getByRole('button', { name: 'This tile won' }).click();
  await expect(page.getByText(/Escalera ½/)).toBeVisible();
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.locator('.scorer__hand').evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await shot(page, '02-score-a-real-game');

  // 8. Ask the coach about any hand
  await page.goto(`/?safe=${SAFE}`);
  await page.getByRole('button', { name: 'Practice' }).click();
  await page.getByRole('button', { name: 'Ask the coach' }).click();
  await page.getByLabel('Rules').selectOption('classicNoJoker');
  for (const t of [...run('Characters', [1, 2, 3, 4, 5, 6, 7, 8, 9]), ...run('Dots', [2, 3, 4]), ...run('Bamboo', [1, 6, 7]), '9 Dots', '9 Dots']) await add(t);
  await expect(page.getByText('Throw 1 Bamboo.')).toBeVisible();
  await shot(page, '03-ask-the-coach');

  // 9. A tournament night for eight after its first round
  await page.goto(`/?safe=${SAFE}`);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`/?safe=${SAFE}`);
  await page.getByRole('button', { name: 'Score a real game' }).click();
  await page.getByRole('button', { name: 'Tournament night' }).click();
  await page.getByLabel('One name on each line').fill('Ana\nBen\nCora\nDado\nEli\nFe\nGio\nHana');
  await page.getByLabel('Rounds').selectOption('3');
  await page.getByRole('button', { name: 'Draw the seats' }).click();
  for (const [table, scores] of [['Table 1', ['10', '-3.5', '-2']], ['Table 2', ['-1', '6.5', '-4']]] as const) {
    await page.getByRole('region', { name: table }).getByRole('button', { name: 'Enter the scores' }).click();
    for (const [k, x] of scores.entries()) await page.getByRole('textbox').nth(k).fill(x);
    await page.getByRole('button', { name: 'Save the scores' }).click();
  }
  await shot(page, '05-tournament-night');
});
