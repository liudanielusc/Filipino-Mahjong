import { type Page, expect } from '@playwright/test';

/** Accept any confirm() (e.g. "replace your game in progress?"). */
export function acceptDialogs(page: Page) {
  page.on('dialog', (d) => void d.accept());
}

export async function rackLabels(page: Page): Promise<string[]> {
  return page.locator('.rack .tile').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
}

/**
 * Play like a simple human through the UI only: take a win if offered, otherwise pass on claims,
 * otherwise discard the right-most legal tile (tap, tap again). Stops when `done()` is true.
 */
export async function playUntil(page: Page, done: () => Promise<boolean>, maxSteps = 600): Promise<void> {
  for (let i = 0; i < maxSteps; i++) {
    if (await done()) return;
    const win = page.locator('.actions .btn--win');
    if (await win.count()) {
      await win.first().click();
      continue;
    }
    const pass = page.locator('.actions button', { hasText: /^Pass$/ });
    if (await pass.count()) {
      await pass.first().click();
      continue;
    }
    const status = (await page.locator('.actions__status').first().textContent().catch(() => '')) ?? '';
    if (status.startsWith('Tap a tile')) {
      const tile = page.locator('.rack button.tile:not(.tile--dim)').last();
      await tile.click();
      await tile.click();
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error('playUntil: gave up');
}

export const resultVisible = (page: Page) => async () => (await page.locator('.modal .result__title').count()) > 0;

/** Start a new game from the home screen with the setup screen's current choices. */
export async function startDefaultGame(page: Page, seed: string) {
  await page.goto(`/?seed=${seed}`);
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('.rack')).toBeVisible();
}

export async function setSelect(page: Page, label: string, value: string) {
  await page.getByRole('combobox', { name: label }).selectOption(value);
}
