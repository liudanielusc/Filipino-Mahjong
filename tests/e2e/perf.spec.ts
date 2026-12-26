// Performance measurements on the production build (QA Phase 7). Browser numbers with 4x CPU
// throttling as a rough phone proxy; not a substitute for Instruments on a real iPhone.
// Writes qa-artifacts/perf-<project>.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { playUntil, resultVisible } from './helpers';
import { APP_NAME } from '../../src/brand';

test('cold start, game start, tap latency, long tasks and memory over a long session', async ({ page }, info) => {
  test.skip(!['iphone-14', 'desktop'].includes(info.project.name), 'measured on iPhone 14 viewport and desktop');
  test.setTimeout(600_000);
  const throttle = info.project.name === 'iphone-14' ? 4 : 1;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await cdp.send('Performance.enable');

  const t0 = Date.now();
  await page.goto('/?seed=perf');
  await expect(page.getByRole('heading', { name: APP_NAME })).toBeVisible();
  const coldStartMs = Date.now() - t0;
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    return { domContentLoaded: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), transferKB: Math.round(n.transferSize / 1024) };
  });
  await page.evaluate(() => {
    (window as unknown as { __long: number[] }).__long = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (window as unknown as { __long: number[] }).__long.push(e.duration))).observe({ type: 'longtask', buffered: true });
  });

  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('combobox', { name: 'Game speed' }).selectOption('fast');
  await page.getByRole('combobox', { name: 'Length' }).selectOption('hands');
  await page.getByRole('combobox', { name: 'Hands', exact: true }).selectOption('8');
  const s0 = Date.now();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('.rack .tile').first()).toBeVisible();
  const gameStartMs = Date.now() - s0;

  // tap latency: time from tap to the tile showing as selected (measured inside the page)
  await playUntil(page, async () => (await page.locator('.actions__status', { hasText: 'Tap a tile' }).count()) > 0);
  const tapMs = await page.evaluate(async () => {
    const tile = [...document.querySelectorAll<HTMLButtonElement>('.rack button.tile:not(.tile--dim)')].at(-1)!;
    const t = performance.now();
    tile.click();
    await new Promise<void>((res) => {
      const check = () => (tile.classList.contains('tile--selected') ? res() : requestAnimationFrame(check));
      check();
    });
    return Math.round((performance.now() - t) * 10) / 10;
  });

  const heap = async () => Math.round(((await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0) / 1024 / 1024 * 10) / 10;
  const heapStart = await heap();
  let hands = 0;
  for (; hands < 8; hands++) {
    await playUntil(page, resultVisible(page));
    if ((await page.locator('.modal .result__title').textContent()) === 'Game over') break;
    await page.locator('.modal').getByRole('button', { name: 'Next hand' }).click();
  }
  await cdp.send('HeapProfiler.collectGarbage').catch(() => undefined);
  const heapEnd = await heap();
  const longTasks = await page.evaluate(() => (window as unknown as { __long: number[] }).__long);

  const report = {
    project: info.project.name, cpuThrottle: throttle, coldStartMs, nav, gameStartMs, tapToSelectedMs: tapMs,
    handsPlayed: hands + 1, heapMB: { start: heapStart, afterSession: heapEnd },
    longTasks: { count: longTasks.length, over100ms: longTasks.filter((d) => d > 100).length, maxMs: Math.round(Math.max(0, ...longTasks)) },
  };
  mkdirSync('qa-artifacts', { recursive: true });
  writeFileSync(`qa-artifacts/perf-${info.project.name}.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  expect(tapMs).toBeLessThan(150);
  expect(heapEnd).toBeLessThan(heapStart + 40); // no runaway growth over a long session
});

// Boot measured without Playwright's selector engine (which itself shows up as a long task in the test above).
test('the app boots without long tasks', async ({ page }, info) => {
  test.skip(!['iphone-14', 'desktop'].includes(info.project.name), 'measured on iPhone 14 viewport and desktop');
  await page.addInitScript(() => {
    const w = window as unknown as { __lt: number[] };
    w.__lt = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__lt.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true });
  });
  await page.goto('/');
  await page.waitForTimeout(1500);
  const longTasks = await page.evaluate(() => (window as unknown as { __lt: number[] }).__lt);
  const fcp = await page.evaluate(() => Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1));
  mkdirSync('qa-artifacts', { recursive: true });
  writeFileSync(`qa-artifacts/perf-boot-${info.project.name}.json`, JSON.stringify({ longTasks, firstContentfulPaintMs: fcp }, null, 2));
  expect(longTasks.filter((d) => d > 100)).toEqual([]);
  expect(fcp).toBeGreaterThan(0);
  expect(fcp).toBeLessThan(1500);
});
