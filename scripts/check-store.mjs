// Checks everything uploaded by hand to App Store Connect against Apple's limits, and writes docs/LAUNCH_KIT.md from it.
//   node scripts/check-store.mjs            check (also fails if the kit is out of date)
//   node scripts/check-store.mjs --write    regenerate the kit
//   node scripts/check-store.mjs --online   also check that the public URLs load and the name is not taken
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const problems = [];
const need = (ok, msg) => ok || problems.push(msg);
const lf = (s) => s.replace(/\r\n/g, '\n');
const text = (n) => lf(readFileSync(`store/metadata/${n}.txt`, 'utf8')).trim();

const LIMITS = { name: 30, subtitle: 30, promotional_text: 170, keywords: 100, description: 4000, review_notes: 4000, support_url: 255, marketing_url: 255, privacy_url: 255 };
const meta = Object.fromEntries(Object.keys(LIMITS).map((k) => [k, text(k)]));
for (const [k, max] of Object.entries(LIMITS)) {
  const n = k === 'keywords' ? Buffer.byteLength(meta[k]) : [...meta[k]].length;
  need(n > 0 && n <= max, `${k}: ${n} characters, limit ${max}`);
}
const words = meta.keywords.split(',');
need(!/,\s|\s,/.test(meta.keywords), 'keywords: no spaces around commas (they use up the limit)');
need(new Set(words).size === words.length, 'keywords: duplicates');
const indexed = `${meta.name} ${meta.subtitle}`.toLowerCase().match(/[a-z0-9]+/g);
for (const w of words) need(!indexed.includes(w), `keywords: "${w}" is already in the name or subtitle`);

const brand = readFileSync('src/brand.ts', 'utf8');
need(brand.includes(`APP_NAME = '${meta.name}'`), 'store name and src/brand.ts APP_NAME differ');
const label = /APP_SHORT_NAME = '([^']+)'/.exec(brand)?.[1];
need(new RegExp(`<key>CFBundleDisplayName</key>\\s*<string>${label}</string>`).test(readFileSync('ios/App/App/Info.plist', 'utf8')), 'icon label in Info.plist and src/brand.ts differ');

// Apple's accepted landscape sizes for the sets we upload
const SETS = { 'iphone-medium': [2622, 1206], 'iphone-large': [2868, 1320], 'iphone-duo-outer': [2034, 1398], 'iphone-duo-inner': [2853, 2007] };
const SHOTS = [
  ['01-table.png', 'a hand in progress, one tile lifted'], ['02-claim.png', 'claiming a discard'], ['03-result.png', 'a winning hand with its score'],
  ['04-setup.png', 'rule sets and house rules'], ['05-tutorial.png', 'a practice lesson'], ['06-home.png', 'the main menu'],
];
for (const [set, [w, h]] of Object.entries(SETS)) {
  const dir = `store/screenshots/${set}`;
  need(existsSync(dir) && readdirSync(dir).filter((f) => f.endsWith('.png')).length === SHOTS.length, `${dir}: expected ${SHOTS.length} PNGs`);
  for (const [f] of SHOTS) {
    if (!existsSync(`${dir}/${f}`)) continue;
    const b = readFileSync(`${dir}/${f}`);
    need(b.readUInt32BE(16) === w && b.readUInt32BE(20) === h, `${dir}/${f}: ${b.readUInt32BE(16)} x ${b.readUInt32BE(20)}, expected ${w} x ${h}`);
    need(b[25] === 2, `${dir}/${f}: has an alpha channel (run scripts/flatten-screenshots.py)`);
  }
}

const block = (k) => `\`\`\`text\n${meta[k]}\n\`\`\``;
const kit = lf(readFileSync('store/launch-kit.template.md', 'utf8')).replace(/\{\{(\w+)(?::(\w+))?\}\}/g, (all, k, how) => {
  if (k === 'shots') return SHOTS.map(([f, d], i) => `${i + 1}. \`${f}\`: ${d}`).join('\n');
  if (!(k in meta)) return (problems.push(`launch kit template: unknown field ${all}`), all);
  return how === 'inline' ? meta[k] : block(k);
});
if (process.argv.includes('--write')) writeFileSync('docs/LAUNCH_KIT.md', kit);
else need(existsSync('docs/LAUNCH_KIT.md') && lf(readFileSync('docs/LAUNCH_KIT.md', 'utf8')) === kit, 'docs/LAUNCH_KIT.md is out of date: run node scripts/check-store.mjs --write');

if (process.argv.includes('--online')) {
  await Promise.all(['support_url', 'marketing_url', 'privacy_url'].map(async (k) => {
    const r = await fetch(meta[k]).catch(() => null);
    need(r?.ok, `${k} does not load: ${meta[k]}`);
  }));
  for (const country of ['us', 'ph']) {
    const r = await fetch(`https://itunes.apple.com/search?${new URLSearchParams({ term: meta.name, entity: 'software', country, limit: '50' })}`);
    const taken = (await r.json()).results.find((a) => a.trackName.toLowerCase() === meta.name.toLowerCase());
    need(!taken, `"${meta.name}" is already on the ${country} store (${taken?.sellerName})`);
  }
}

if (problems.length) {
  for (const p of problems) console.log(`::error::${p}`);
  process.exit(1);
}
console.log('Store material OK');
