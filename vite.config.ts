import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Content Security Policy for the production build only (the dev server needs inline scripts for HMR).
// The app is fully offline: scripts and connections stay on the app's own origin (capacitor://localhost on iOS).
// style-src needs 'unsafe-inline' for React style attributes; img-src needs data: for the SVG tile faces.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const csp = (): Plugin => ({
  name: 'pm-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
});

export default defineConfig({
  plugins: [react(), csp()],
  base: './',
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    globals: true,
    // several tests play whole seeded games; give them room on slower machines and CI runners
    testTimeout: 60_000,
  },
});
