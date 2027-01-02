// Keeps the App Store page in step with the app.
//   node scripts/store/check.mjs                       what CI runs
//   node scripts/store/check.mjs --write               rebuild store/LISTING.md, the page to paste from
//   node scripts/store/check.mjs --freeze 1.0.0-15     keep a copy of the page as it goes out with that build
// It fails when a screen of the app is missing from store/store.json, when a feature is not sold in the description,
// when a text breaks one of Apple's limits, or when a picture is missing or the wrong size.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { sizeOf } from './size.mjs';

const problems = [], notes = [];
const need = (ok, say) => { if (!ok) problems.push(say); };
const lf = (s) => s.replace(/\r\n/g, '\n');
const store = JSON.parse(readFileSync('store/store.json', 'utf8'));

// Texts and Apple's limits: developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information
const LIMITS = { name: 30, subtitle: 30, promotional_text: 170, keywords: 100, description: 4000, whats_new: 4000, review_notes: 4000 };
const text = {};
for (const [k, max] of Object.entries(LIMITS)) {
  const f = `store/metadata/${k}.txt`;
  if (!existsSync(f)) { need(false, `${f} is missing`); continue; }
  text[k] = lf(readFileSync(f, 'utf8')).trim();
  const n = k === 'keywords' || k === 'review_notes' ? Buffer.byteLength(text[k]) : [...text[k]].length;
  need(n > 0 && n <= max, `${k}: ${n} of ${max} characters`);
}
const words = (text.keywords ?? '').split(','), front = `${text.name} ${text.subtitle}`.toLowerCase(), indexed = new Set(front.match(/[\p{L}\p{N}]+/gu));
for (const w of words) {
  need(w === w.trim(), `keywords: no spaces around commas ("${w}")`);
  need([...w].length > 2, `keywords: "${w}" is too short, Apple asks for more than two characters`);
  need(!indexed.has(w.toLowerCase()), `keywords: "${w}" is already in the name or subtitle, which are searched anyway`);
}
need(new Set(words).size === words.length, 'keywords: one is there twice');
// Guideline 2.3.7: no prices, no other companies' names, no claims nobody can check.
const shown = `${front} ${store.shots.map((s) => `${s.title} ${s.sub}`).join(' ')}`.toLowerCase();
for (const w of ['free', 'best', '#1', 'number one', 'guaranteed', 'sale']) need(!new RegExp(`(^|[^\\p{L}])${w}([^\\p{L}]|$)`, 'u').test(shown), `"${w}" may not stand in the name, subtitle or pictures (guideline 2.3.7)`);
for (const w of ['yahoo', 'espn', 'nba', 'zillow', 'redfin', 'realtor.com', 'dealcheck', 'biggerpockets', 'android', 'google play']) need(!new RegExp(`(^|[^\\p{L}])${w}([^\\p{L}]|$)`, 'u').test(`${shown} ${text.keywords}`.toLowerCase()), `"${w}" is somebody else's name: keep it out of the name, subtitle, keywords and pictures`);

// Every screen belongs to a feature, and every feature is sold in the description or says why not.
const claimed = new Map(), ids = new Set(), flat = (s) => s.replace(/\s+/g, ' ');
for (const f of store.features) {
  need(!ids.has(f.id), `features: "${f.id}" is there twice`);
  ids.add(f.id);
  for (const s of f.screens) { need(existsSync(s), `features: ${f.id} names ${s}, which is gone`); claimed.set(s, f.id); }
  if (f.unsold) continue;
  need(Boolean(f.says), `features: "${f.id}" needs "says" (a phrase from the description that sells it) or "unsold" (why it is left out)`);
  if (f.says) need(flat(text.description ?? '').includes(f.says), `description: nothing sells "${f.id}" any more (looked for "${f.says}")`);
}
const glob = (g) => new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '(.+/)?').replace(/\*/g, '[^/]*')}$`);
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${d}/${e.name}`) : [`${d}/${e.name}`]));
for (const f of files('src')) {
  if (!store.watch.some((g) => glob(g).test(f)) || claimed.has(f) || store.notScreens[f] || /\.test\./.test(f)) continue;
  need(false, `${f} is new to the store page. Add it to a feature in store/store.json and sell that feature in store/metadata/description.txt, or list it under "notScreens" with the reason.`);
}
for (const f of Object.keys(store.notScreens)) need(existsSync(f), `store.json: notScreens names ${f}, which is gone`);

// Pictures
need(store.shots.length >= 1 && store.shots.length <= 10, 'Apple takes 1 to 10 pictures');
for (const s of store.shots) need(ids.has(s.feature), `shots: ${s.file} shows "${s.feature}", which is not a feature`);
if (!store.picturesPending) {
  for (const set of store.sets) for (const s of store.shots) {
    const f = `store/screenshots/${set.name}/${s.file}.jpg`;
    if (!existsSync(f)) { need(false, `${f} is missing: push to a store/… branch or run the "Store pictures" workflow`); continue; }
    const p = sizeOf(readFileSync(f));
    need(p.width === set.width && p.height === set.height && !p.alpha, `${f} is ${p.width} x ${p.height}${p.alpha ? ' with transparency' : ''}, expected ${set.width} x ${set.height}`);
  }
  const made = existsSync('store/screenshots/made.json') ? JSON.parse(readFileSync('store/screenshots/made.json', 'utf8')).screens : {};
  const print = (f) => createHash('sha1').update(lf(readFileSync(f, 'utf8'))).digest('hex').slice(0, 12);
  const old = Object.keys(made).filter((f) => existsSync(f) && print(f) !== made[f]);
  if (old.length) notes.push(`These screens changed after their store pictures were taken, so take new ones before the next release: ${old.join(', ')}`);
}
const icon = store.icon;
need(existsSync(icon), `${icon} is missing`);
if (existsSync(icon)) { const p = sizeOf(readFileSync(icon)); need(p.width === 1024 && p.height === 1024 && !p.alpha, 'the icon must be 1024 x 1024 without transparency'); }

// The page to paste from
const box = (k) => `\`\`\`text\n${text[k]}\n\`\`\``;
const page = `# ${text.name}: App Store page

Made by \`node scripts/store/check.mjs --write\` from the files in \`store/\`. Change those, not this page. GitHub puts a copy button on every grey box.

**Goes with:** ${store.goesWith}
${store.warning ? `\n> **${store.warning}**\n` : ''}
| | |
|---|---|
| Category | ${store.category} |
| Price | ${store.price} |
| Bundle ID | \`${store.bundleId}\` |

## Name (${[...text.name].length} of 30)
${box('name')}
## Subtitle (${[...text.subtitle].length} of 30)
${box('subtitle')}
## Promotional text (${[...text.promotional_text].length} of 170, can be changed any time without a review)
${box('promotional_text')}
## Keywords (${Buffer.byteLength(text.keywords)} of 100)
${box('keywords')}
## Description (${[...text.description].length} of 4,000)
${box('description')}
## What's new (not shown for a first version)
${box('whats_new')}
## Notes for App Review
${box('review_notes')}
## Pictures, in this order

Upload each folder to its own slot: ${store.sets.map((s) => `\`store/screenshots/${s.name}/\` (${s.slot}, ${s.width} × ${s.height})`).join(', ')}.

${store.shots.map((s, i) => `${i + 1}. \`${s.file}.jpg\`: ${s.title.replace(/[*]/g, '').replace(/\n/g, ' ')}`).join('\n')}

## What the page leaves out, and why
${store.features.filter((f) => f.unsold).map((f) => `- **${f.id}:** ${f.unsold}`).join('\n') || 'Nothing.'}
`;
if (process.argv.includes('--write')) writeFileSync('store/LISTING.md', page);
else need(existsSync('store/LISTING.md') && lf(readFileSync('store/LISTING.md', 'utf8')) === page, 'store/LISTING.md is out of date: run node scripts/store/check.mjs --write');

const at = process.argv.indexOf('--freeze');
if (at > 0 && !problems.length) {
  const build = process.argv[at + 1];
  if (!/^\d+\.\d+\.\d+-\d+$/.test(build ?? '')) throw new Error('--freeze needs a version and build, like 1.0.0-15');
  const dir = `store/builds/${build}`;
  if (existsSync(dir)) throw new Error(`${dir} is there already: a page that went out is never rewritten`);
  mkdirSync(dir, { recursive: true });
  cpSync('store/metadata', `${dir}/metadata`, { recursive: true });
  cpSync('store/LISTING.md', `${dir}/LISTING.md`);
  console.log(`kept the page for build ${build} in ${dir}`);
}

for (const n of notes) console.log(`::warning::${n}`);
if (problems.length) { for (const p of problems) console.log(`::error::${p}`); process.exit(1); }
console.log(`Store page OK: ${store.features.filter((f) => !f.unsold).length} features sold, ${store.shots.length} pictures`);
