// End-to-end tests against the real production build (with E2E hooks enabled: VITE_E2E=1).
// Locally they run in the installed Microsoft Edge (no browser download); in CI, Playwright's
// Chromium. iPhone viewports are browser emulation, not native iOS. See QA_MASTER_PLAN.md.
import { defineConfig } from '@playwright/test';

const PORT = 4174;
const RELAY_PORT = 4175;
const iphone = (width: number, height: number) => ({ viewport: { width, height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...(process.env.CI ? {} : { channel: 'msedge' }),
    trace: 'retain-on-failure',
    actionTimeout: 15_000, // a click that cannot land (e.g. covered element) fails fast instead of hanging
    screenshot: 'only-on-failure',
  },
  webServer: [{ command: `node relay/local.mjs --port ${RELAY_PORT}`, port: RELAY_PORT, reuseExistingServer: !process.env.CI }, {
    command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    env: { VITE_E2E: '1', VITE_RELAY_URL: `ws://localhost:${RELAY_PORT}` },
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  }],
  // landscape sizes; safe areas are simulated per project in the layout tests
  projects: [
    { name: 'iphone-se', use: iphone(667, 375), metadata: { safe: '0,0,0,0' } },
    { name: 'iphone-14', use: iphone(844, 390), metadata: { safe: '0,47,21,47' } },
    { name: 'iphone-15-pro', use: iphone(852, 393), metadata: { safe: '0,59,21,59' } },
    { name: 'iphone-15-pro-max', use: iphone(932, 430), metadata: { safe: '0,59,21,59' } },
    // iPhone Duo (folding, Xcode 27.1 SDK): outer display, inner display, and the inner display's left half in
    // Split View, which apps cannot opt out of. In the Xcode 27.1 Simulator the outer camera side takes ~70pt and
    // was on the left; tested here with some margin.
    { name: 'iphone-duo-outer', use: iphone(678, 466), metadata: { safe: '0,0,21,80' } },
    { name: 'iphone-duo-inner', use: iphone(951, 669), metadata: { safe: '0,0,21,0' } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } }, metadata: { safe: '0,0,0,0' } },
  ],
});
