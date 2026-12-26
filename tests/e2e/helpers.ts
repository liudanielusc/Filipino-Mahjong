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
 * otherwise discard the right-most legal tile (tap, tap again), and go on to the next hand when one ends.
 * Stops when `done()` is true.
 */
export async function playUntil(page: Page, done: () => Promise<boolean>, maxSteps = 600): Promise<void> {
  const t0 = Date.now();
  for (let i = 0; i < maxSteps; i++) {
    if (process.env.E2E_DEBUG && i % 20 === 0) {
      const st = await page.locator('.actions').first().textContent().catch(() => '?');
      console.log(`[playUntil] step ${i} t=${Date.now() - t0}ms actions="${st}"`);
    }
    if (await done()) return;
    // the hand ended before done(): carry on like a player would, instead of waiting at the result screen
    const next = page.locator('.modal').getByRole('button', { name: 'Next hand' });
    if (await next.count()) {
      await next.click();
      continue;
    }
    if (await page.locator('.modal .result__title', { hasText: 'Game over' }).count()) throw new Error('playUntil: the match ended first');
    // a tile left selected shows a Discard button instead of the hint: finish that discard
    const discardBtn = page.locator('.actions button', { hasText: /^Discard/ });
    if (await discardBtn.count()) {
      await discardBtn.first().click();
      continue;
    }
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
    const status = (await page.locator('.actions__status').first().textContent({ timeout: 1000 }).catch(() => '')) ?? '';
    if (status.startsWith('Tap a tile')) {
      if (await done()) return; // the turn may have started since the check above; do not play it away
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
