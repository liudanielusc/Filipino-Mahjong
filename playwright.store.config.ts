// App Store screenshots (every iPhone set worth uploading, landscape) rendered by WebKit, the engine behind the iOS
// web view, from the production build with the E2E hooks (seeded deals, simulated safe areas).
// Run on macOS so the Chinese tile glyphs use the same system fonts as iPhone (PingFang / Songti):
//   npx playwright install webkit && npx playwright test -c playwright.store.config.ts
// Output: store/screenshots/<project>/*.png; then `python scripts/flatten-screenshots.py` (Apple refuses alpha). Manual workflow: .github/workflows/store-screenshots.yml
import { defineConfig } from '@playwright/test';

const PORT = 4175;

export default defineConfig({
  testDir: 'tests/store',
  outputDir: 'test-results-store',
  timeout: 300_000,
  fullyParallel: true,
  workers: 2,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: 'webkit',
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    actionTimeout: 15_000,
  },
  // Sizes: developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications (Dec 2026).
  projects: [
    // required: "iPhone with Dynamic Island (medium display)", 2622 × 1206
    { name: 'iphone-medium', use: { viewport: { width: 874, height: 402 } }, metadata: { safe: '0,62,21,62' } },
    // optional, sharper on Pro Max: "(large display)", 2868 × 1320
    { name: 'iphone-large', use: { viewport: { width: 956, height: 440 } }, metadata: { safe: '0,62,21,62' } },
    // optional until April 2027, then required for apps built with the iOS 27.1 SDK: 2034 × 1398 and 2853 × 2007
    { name: 'iphone-duo-outer', use: { viewport: { width: 678, height: 466 } }, metadata: { safe: '0,62,21,0' } },
    { name: 'iphone-duo-inner', use: { viewport: { width: 951, height: 669 } }, metadata: { safe: '0,0,21,0' } },
  ],
  webServer: {
    command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    env: { VITE_E2E: '1' },
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
