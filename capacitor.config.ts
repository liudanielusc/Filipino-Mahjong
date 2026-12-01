import type { CapacitorConfig } from '@capacitor/cli';

// The iOS shell loads the same built web app from `dist/`, so the engine and UI are identical to the web build.
// appId follows the pattern of your other apps. It becomes permanent once the first build is uploaded to App Store
// Connect; until then it can still be changed here (and in scripts/check-mobile-config.mjs and the release workflow).
const config: CapacitorConfig = {
  appId: 'io.github.liudanielusc.pinoymahjong',
  appName: 'Pinoy Mahjong',
  webDir: 'dist',
  // Bridge logging only in debug builds; TestFlight/App Store builds log nothing.
  loggingBehavior: 'debug',
  ios: {
    contentInset: 'never', // safe areas are handled in CSS (env(safe-area-inset-*))
    // The web view is white (systemBackground) until the page paints; match the felt so the launch
    // image hands over to the menu without a white flash (seen in the first Simulator run).
    backgroundColor: '#093426',
  },
};

export default config;
