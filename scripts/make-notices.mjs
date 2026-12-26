// Writes public/third-party-notices.txt, which Vite copies into the web build and therefore into the iOS app
// bundle, so the license notices of everything the app ships travel with it.
// Usage: node scripts/make-notices.mjs   (re-run after dependency changes; CI-free, reads node_modules only)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

// Runtime code that ends up in the app: the web bundle (React, Capacitor JS) and the native shell (Capacitor iOS,
// which includes Apache Cordova compatibility code, plus the two plugins).
const PACKAGES = ['react', 'react-dom', 'scheduler', '@capacitor/core', '@capacitor/ios', '@capacitor/haptics', '@capacitor/preferences'];

const parts = [
  'Todas! Filipino Mahjong — third-party notices',
  '',
  'Todas! Filipino Mahjong includes the following open-source software. The game itself, its tile art, icon, launch image',
  'and sounds are original work and are not covered by these notices.',
  '',
];
for (const name of PACKAGES) {
  const dir = `node_modules/${name}`;
  const pkg = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'));
  parts.push('='.repeat(78), `${pkg.name} ${pkg.version} — ${pkg.license}`, pkg.homepage ?? '', '-'.repeat(78), readFileSync(`${dir}/LICENSE`, 'utf8').trim(), '');
}
parts.push(
  '='.repeat(78),
  'Apache Cordova (portions included in @capacitor/ios, "CapacitorCordova") — Apache-2.0',
  'https://cordova.apache.org',
  '-'.repeat(78),
  'Licensed to the Apache Software Foundation (ASF) under one or more contributor license agreements.',
  'The ASF licenses these files under the Apache License, Version 2.0 (the "License"); you may not use them except',
  'in compliance with the License. You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0',
  'Unless required by applicable law or agreed to in writing, software distributed under the License is distributed',
  'on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.',
  '',
);
mkdirSync('public', { recursive: true });
writeFileSync('public/third-party-notices.txt', parts.join('\n'));
console.log(`wrote public/third-party-notices.txt (${PACKAGES.length} packages + Apache Cordova)`);
