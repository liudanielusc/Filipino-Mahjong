// iPhone layout checks (browser emulation, landscape) with simulated safe areas, plus screenshots
// of every critical screen into qa-artifacts/<project>/ for visual review.
import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

const shot = (page: Page, project: string, name: string) => page.screenshot({ path: `qa-artifacts/${project}/${name}.png` });

async function noHorizontalOverflow(page: Page) {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(sw).toBeLessThanOrEqual(iw);
}

test('critical screens fit the screen and respect the safe areas', async ({ page }, info) => {
  const safe = String(info.project.metadata.safe ?? '0,0,0,0');
  const [, r, , l] = safe.split(',').map(Number) as [number, number, number, number];
  const p = info.project.name;

  await page.goto(`/?safe=${safe}`);
  await noHorizontalOverflow(page);
  await shot(page, p, '01-home');

  await page.getByRole('button', { name: 'New game' }).click();
  await noHorizontalOverflow(page);
  await shot(page, p, '02-setup');

  await page.goto(`/?safe=${safe}`);
  await page.getByRole('button', { name: 'Score a real game' }).click();
  await page.getByRole('button', { name: 'Start scoring' }).click();
  await noHorizontalOverflow(page);
  await shot(page, p, '14-score-sheet');
  await page.getByRole('button', { name: 'Someone won' }).click();
  await noHorizontalOverflow(page);
  const pal = await page.locator('.scorer__palette').evaluate((el) => ({ right: el.getBoundingClientRect().right, inner: window.innerWidth }));
  expect(pal.right).toBeLessThanOrEqual(pal.inner - r); // every tile can be reached
  await shot(page, p, '15-win-form');

  // the table with a full 17-tile hand (the máno's first turn is at most 17; scenario gives 17)
  await page.goto(`/?scenario=selfDraw&safe=${safe}`);
  await expect(page.locator('.rack')).toBeVisible();
  await noHorizontalOverflow(page);
  const vw = page.viewportSize()!;
  const tiles = await page.locator('.rack .tile').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((b) => ({ x: b.x, w: b.width, h: b.height, bottom: b.bottom })));
  expect(tiles).toHaveLength(17);
  for (const t of tiles) {
    expect(t.x).toBeGreaterThanOrEqual(l); // not under the sensor housing (QA-01)
    expect(t.x + t.w).toBeLessThanOrEqual(vw.width - r);
    expect(t.bottom).toBeLessThanOrEqual(vw.height);
    expect(t.w).toBeGreaterThanOrEqual(28); // distinguishable and tappable
    expect(t.h).toBeGreaterThanOrEqual(38);
  }
  const { sh, ih } = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: window.innerHeight }));
  expect(sh).toBeLessThanOrEqual(ih); // no vertical scrolling during play
  for (const b of await page.locator('.actions button, .table__menu button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) {
    expect(b).toBeGreaterThanOrEqual(32);
  }
  // opponent badges must not be clipped by the screen edge (QA-18)
  for (const box of await page.locator('.opponent .seat-badge').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()))) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vw.width + 0.5);
  }
  // a selected (lifted) tile must still receive the second tap, not the action row above it
  const lifted = page.locator('.rack button.tile:not(.tile--dim)').last();
  await lifted.click();
  const hit = await lifted.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + 4);
    return el === top || el.contains(top);
  });
  expect(hit).toBe(true);
  await lifted.click(); // second tap discards
  await expect(page.locator('.pond--seat0 .tile')).toHaveCount(1);
  await page.goto(`/?scenario=selfDraw&safe=${safe}`);
  // top-right menu must not cover the top opponent's badge
  const menuClearsBadge = async () => {
    const menu = await page.locator('.table__menu').boundingBox();
    const top = await page.locator('.opponent--top .seat-badge').boundingBox();
    expect(menu && top && (top.x + top.width <= menu.x || top.y >= menu.y + menu.height)).toBeTruthy();
  };
  await menuClearsBadge();
  await shot(page, p, '03-table');
  // with a joker in play the menu gains a "Jokers" button and is widest (QA-33)
  await page.goto(`/?scenario=joker&safe=${safe}`);
  await expect(page.getByRole('button', { name: 'Jokers' })).toBeVisible();
  await menuClearsBadge();
  await noHorizontalOverflow(page);
  await page.goto(`/?scenario=selfDraw&safe=${safe}`);

  await page.getByRole('button', { name: 'Búnot!' }).click();
  await expect(page.locator('.result')).toBeVisible();
  await noHorizontalOverflow(page);
  await shot(page, p, '04-result');

  await page.goto(`/?scenario=pung&safe=${safe}`);
  await expect(page.locator('.actions--claim')).toBeVisible();
  await shot(page, p, '05-claim');

  await page.goto(`/?safe=${safe}`);
  await page.getByRole('button', { name: 'How to play' }).click();
  await noHorizontalOverflow(page);
  await shot(page, p, '06-tutorial');

  await page.goto(`/?safe=${safe}`);
  await page.getByRole('button', { name: 'Practice' }).click();
  await noHorizontalOverflow(page);
  await shot(page, p, '07-practice');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.coach__rack')).toBeVisible({ timeout: 60_000 });
  await noHorizontalOverflow(page);
  await shot(page, p, '08-problem');
});

test('no serious accessibility violations on the main screens', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone-14', 'run once');
  const check = async (name: string) => {
    const r = await new AxeBuilder({ page }).analyze();
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => `${name}: ${v.id} (${v.nodes.length}) ${v.help} :: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 120)).join(' | ')}`)).toEqual([]);
  };
  await page.goto('/');
  await check('home');
  await page.getByRole('button', { name: 'New game' }).click();
  await check('setup');
  await page.goto('/?scenario=pung');
  await check('table+claim');
  await page.goto('/?scenario=selfDraw');
  await page.getByRole('button', { name: 'Búnot!' }).click();
  await check('result');
  await page.goto('/');
  await page.getByRole('button', { name: 'How to play' }).click();
  await check('tutorial');
  await page.goto('/');
  await page.getByRole('button', { name: 'Practice' }).click();
  await check('practice');
  await page.getByRole('button', { name: 'Ask the coach' }).click();
  await check('ask the coach');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.coach__rack')).toBeVisible({ timeout: 60_000 });
  await check('problem');
  await page.goto('/');
  await page.getByRole('button', { name: 'Score a real game' }).click();
  await check('scorer start');
  await page.getByRole('button', { name: 'Tournament night' }).click();
  await check('tournament start');
  await page.getByLabel('One name on each line').fill('Ana\nBen\nCora\nDado\nEli\nFe\nGio\nHana');
  await page.getByRole('button', { name: 'Draw the seats' }).click();
  await check('tournament round');
  await page.getByRole('button', { name: 'End the night' }).click();
  await page.getByRole('button', { name: 'Clear the night' }).click();
  await page.goto('/');
  await page.getByRole('button', { name: 'Score a real game' }).click();
  await page.getByRole('button', { name: 'Start scoring' }).click();
  await check('score sheet');
  await page.getByRole('button', { name: 'Someone won' }).click();
  await check('win form');
});
