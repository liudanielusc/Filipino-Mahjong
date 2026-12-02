// Store screenshots from real seeded games (not scripted positions), with the 6.9" iPhone landscape safe areas
// (Dynamic Island side 62 pt, home indicator 21 pt). See playwright.store.config.ts.
import { mkdirSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { acceptDialogs, playUntil, resultVisible } from '../e2e/helpers';

const SAFE = '0,62,21,62';
const OUT = 'store/screenshots';
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEED = env.STORE_SEED ?? 'store-1';

const shot = async (page: Page, name: string) => {
  mkdirSync(OUT, { recursive: true });
  await page.waitForTimeout(600); // let animations settle
  await page.screenshot({ path: `${OUT}/${name}.png` });
};

const humanTurn = (page: Page) => async () => (await page.locator('.actions__status', { hasText: 'Tap a tile' }).count()) > 0;
const discardsOnTable = (page: Page) => page.locator('.pond .tile').count();

test('store screenshots', async ({ page }) => {
  acceptDialogs(page);

  // 1. Home screen (first launch, with the tutorial hint)
  await page.goto(`/?safe=${SAFE}&seed=${SEED}`);
  await expect(page.getByRole('heading', { name: 'Pinoy Mahjong' })).toBeVisible();
  await shot(page, '06-home');

  // 2. Tutorial
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.getByRole('heading', { name: 'The table' })).toBeVisible();
  for (let i = 0; i < 20 && (await page.getByRole('heading', { name: 'Discarding' }).count()) === 0; i++) {
    await page.getByRole('button', { name: 'Next' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Discarding' })).toBeVisible(); // a hands-on practice lesson
  await shot(page, '05-tutorial');
  await page.getByRole('button', { name: 'Close' }).click();

  // 3. Setup with house rules
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible();
  await shot(page, '04-setup');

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
  await playUntil(page, async () => (await claimOffered()) || (await resultVisible(page)()));
  if (await claimOffered()) await shot(page, '02-claim');

  // 6. A winning hand's result with the score breakdown. A seeded scripted deal, so the player wins
  //    (escalera, all chow, búnot); the result screen is the real one.
  await page.goto(`/?safe=${SAFE}&scenario=selfDraw`);
  await page.getByRole('button', { name: 'Búnot!' }).click();
  await expect(page.locator('.result h2')).toContainText('You win');
  await shot(page, '03-result');
});
