// App Store screenshots (6.9" iPhone, landscape 2868 × 1320 px) rendered by WebKit, the engine behind the iOS
// web view, from the production build with the E2E hooks (seeded deals, simulated safe areas).
// Run on macOS so the Chinese tile glyphs use the same system fonts as iPhone (PingFang / Songti):
//   npx playwright install webkit && npx playwright test -c playwright.store.config.ts
// Output: store/screenshots/*.png. Manual workflow: .github/workflows/store-screenshots.yml
import { defineConfig } from '@playwright/test';

const PORT = 4175;

export default defineConfig({
  testDir: 'tests/store',
  outputDir: 'test-results-store',
  timeout: 300_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: 'webkit',
    // iPhone 17 Pro Max class (6.9"): 956 × 440 pt landscape at 3x = 2868 × 1320 px
    viewport: { width: 956, height: 440 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    actionTimeout: 15_000,
  },
  webServer: {
    command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    env: { VITE_E2E: '1' },
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
