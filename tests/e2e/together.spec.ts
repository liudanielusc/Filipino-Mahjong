// Two people at one table, each in their own browser, through the real relay (docs/ARCHITECTURE.md, "Playing together").
import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';
import { acceptDialogs, playUntil, rackLabels, resultVisible } from './helpers';

const only = (name: string) => test.skip(name !== 'iphone-14', 'one phone size is enough here; layout.spec covers the others');
const shot = (page: Page, name: string) => page.screenshot({ path: `qa-artifacts/iphone-14/${name}.png` });

async function openTable(page: Page, name: string, query = ''): Promise<string> {
  await page.goto(`/${query}`);
  await page.getByRole('button', { name: 'Play together' }).click();
  await page.getByLabel('Your name').fill(name);
  await shot(page, '20-together-door');
  await page.getByRole('button', { name: 'Open a table' }).click();
  await expect(page.getByText('Open. Others can join now.')).toBeVisible();
  return (await page.getByLabel('Table code').textContent())!;
}

test('J25 two people play a hand together, each on their own phone', async ({ browser, page: ana }, info) => {
  only(info.project.name);
  const other = await browser.newContext({ ...info.project.use } as Parameters<typeof browser.newContext>[0]);
  const ben = await other.newPage();
  for (const p of [ana, ben]) acceptDialogs(p);
  const code = await openTable(ana, 'Ana', '?seed=together-1');

  await ben.goto(`/?table=${code}`); // the invitation link fills the code in
  await ben.getByLabel('Your name').fill('Carlo');
  await ben.getByRole('button', { name: 'Join' }).click();
  await expect(ben.getByText('You have a seat. Waiting for the deal…')).toBeVisible();
  await expect(ana.locator('.together__seats')).toContainText('Carlo');
  await shot(ana, '21-together-lobby');
  for (const p of [ana, ben]) {
    const found = await new AxeBuilder({ page: p }).analyze();
    expect(found.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  }

  await ana.getByRole('button', { name: 'Deal' }).click();
  await expect(ana.locator('.rack .tile').first()).toBeVisible();
  await expect(ben.locator('.rack .tile').first()).toBeVisible();
  await expect(ana.locator('.seat-badge__name', { hasText: 'Carlo' })).toBeVisible();
  await expect(ben.locator('.seat-badge__name', { hasText: 'Ana' })).toBeVisible();
  expect(await rackLabels(ana)).not.toEqual(await rackLabels(ben));
  await shot(ben, '22-together-table');

  // Carlo's phone reloads in the middle of the hand and lands back in his own seat
  await ben.reload();
  await ben.goto('/');
  await ben.getByRole('button', { name: 'Back to your shared table' }).click();
  await expect(ben.locator('.rack .tile').first()).toBeVisible();

  const both = async () => (await resultVisible(ana)()) && (await resultVisible(ben)());
  await Promise.all([playUntil(ana, resultVisible(ana), 900), playUntil(ben, resultVisible(ben), 900)]);
  expect(await both()).toBe(true);
  const score = (p: Page, who: string) => p.locator('.result__balances tr', { hasText: who }).first().locator('td').nth(1).textContent();
  expect(await score(ana, 'Carlo')).toBe(await score(ben, 'You')); // both phones tell the same story
  expect(await score(ben, 'Ana')).toBe(await score(ana, 'You'));
  await expect(ben.getByText(/next hand is dealt from the phone/)).toBeVisible();
  await shot(ben, '23-together-result');
  await ana.getByRole('button', { name: 'Next hand' }).click();
  await expect(ben.locator('.modal')).toHaveCount(0);

  await ana.getByRole('button', { name: 'Menu' }).click();
  await ana.getByRole('button', { name: 'Close the table' }).click();
  await expect(ben.getByText('This table has been closed.')).toBeVisible();
  await other.close();
});

test('J26 a wrong code is explained', async ({ page }, info) => {
  only(info.project.name);
  await page.goto('/?table=ZZZZZZ');
  await page.getByLabel('Your name').fill('Carlo');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByText('There is no table with this code.')).toBeVisible();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByRole('heading', { name: 'Join a table' })).toBeVisible();
});
