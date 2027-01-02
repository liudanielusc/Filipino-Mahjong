import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Content Security Policy for the production build only (the dev server needs inline scripts for HMR).
// The app is offline: scripts and connections stay on the app's own origin (capacitor://localhost on iOS).
// style-src needs 'unsafe-inline' for React style attributes; img-src needs data: for the SVG tile faces.
// The one exception is a build that names a relay (VITE_RELAY_URL) so that people can share a table: it may reach that
// relay and nothing else. `same-origin` is for a table server at home, whose address is not known in advance.
function connect(): string {
  const relay = process.env.VITE_RELAY_URL;
  return !relay ? "'self'" : relay === 'same-origin' ? "'self' ws: wss:" : `'self' ${new URL(relay).origin}`;
}

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  `connect-src ${connect()}`,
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
