// Puts each capture of the running app into its store picture: a headline, a line under it and the phone.
//   node scripts/store/frame.mjs          reads store/raw/<name>.png, writes store/screenshots/<set>/<name>.jpg
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { open, serve } from './browser.mjs';
import { sizeOf } from './size.mjs';

const store = JSON.parse(readFileSync('store/store.json', 'utf8'));
const { theme } = store;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));

function html(shot, img, set) {
  const wide = set.width > set.height, u = (n) => `calc(${n} * 100vw / ${wide ? 956 : 440})`;
  const t = { ...theme, ...(shot.theme ?? {}) };
  // A shot with "whole" shows the phone down to its last row, for screens whose point is at the bottom.
  const phone = wide ? (set.phone ?? 752) : shot.whole ? 352 : 388, edge = wide ? 7 : 8;
  return `<!doctype html><meta charset="utf-8"><style>
    * { box-sizing: border-box; margin: 0 } html, body { height: 100% }
    body { overflow: hidden; background: ${t.background}; color: ${t.ink}; font-family: 'Inter Display', 'SF Pro Display', -apple-system, Inter, 'Segoe UI', sans-serif; text-align: center; -webkit-font-smoothing: antialiased }
    h1 { padding: ${u(wide ? 20 : 46)} ${u(18)} 0; font-size: ${u(wide ? 30 : 37)}; line-height: 1.08; font-weight: 800; letter-spacing: -.022em; text-wrap: balance }
    h1 em { font-style: normal; color: ${t.accent} }
    p { margin: ${u(wide ? 5 : 11)} auto 0; max-width: ${u(wide ? 760 : 372)}; font: 500 ${u(wide ? 14.5 : 17.5)}/1.32 Inter, -apple-system, 'Segoe UI', sans-serif; color: ${t.soft}; text-wrap: balance }
    .phone { position: relative; width: ${u(phone)}; margin: ${u(wide ? 13 : shot.whole ? 20 : 25)} auto 0; padding: ${u(edge)}; border-radius: ${u(wide ? 46 : 62)}; background: #0a0b0d; box-shadow: 0 0 0 ${u(1.2)} ${t.rim}, 0 ${u(18)} ${u(50)} ${t.shadow} }
    .screen { position: relative; overflow: hidden; border-radius: ${u(wide ? 39 : 54)}; background: ${shot.bar ?? t.bar}; font-size: 0 }
    .screen img { width: 100%; display: block }
    .bar { position: relative; height: ${u((54 / 402) * (phone - edge * 2))}; color: ${shot.barInk ?? t.barInk}; font: 600 ${u(15.5)}/1 Inter, -apple-system, sans-serif }
    .bar b { position: absolute; left: ${u(44)}; top: ${u(20)}; font-weight: 600 } .bar i { position: absolute; left: 50%; top: ${u(11)}; width: ${u(112)}; height: ${u(32)}; margin-left: ${u(-56)}; border-radius: 99px; background: #000 }
    .bar svg { position: absolute; right: ${u(34)}; top: ${u(20)}; height: ${u(12.5)}; fill: currentColor }
  </style><h1>${esc(shot.title)}</h1><p>${esc(shot.sub)}</p>
  <div class="phone"><div class="screen">${wide ? '' : `<div class="bar"><b>9:41</b><i></i><svg viewBox="0 0 78 14"><rect x="0" y="9" width="3.4" height="5" rx="1"/><rect x="5" y="6.5" width="3.4" height="7.5" rx="1"/><rect x="10" y="3.5" width="3.4" height="10.5" rx="1"/><rect x="15" y="0" width="3.4" height="14" rx="1"/><path d="M34 3c3 0 5.800 1.200 7.900 3.100l1.500-1.600A13.800 13.800 0 0 0 34 .8c-3.600 0-7 1.400-9.400 3.700l1.500 1.600A11.600 11.600 0 0 1 34 3Zm0 4.300c1.800 0 3.500.7 4.800 1.900l1.500-1.600A9.200 9.200 0 0 0 34 5.100c-2.400 0-4.600.9-6.300 2.500l1.500 1.600A7 7 0 0 1 34 7.300Zm0 3.900c-.9 0-1.700.3-2.300.9L34 14l2.300-1.900c-.6-.6-1.400-.9-2.300-.9Z"/><rect x="50.600" y=".6" width="23" height="12.800" rx="3.800" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.200"/><rect x="52.600" y="2.600" width="19" height="8.800" rx="2.200"/><path d="M75.200 4.800v4.400c.9-.4 1.500-1.200 1.500-2.200s-.6-1.800-1.500-2.200Z" fill-opacity=".5"/></svg></div>`}<img src="${img}"></div></div>`;
}

const srv = await serve('store');
for (const set of store.sets) {
  const w = set.width / 3, h = set.height / 3, page = await open({ width: w, height: h });
  const out = `store/screenshots/${set.name}`, keep = new Set(store.shots.map((s) => `${s.file}.jpg`));
  if (existsSync(out)) for (const f of readdirSync(out)) if (!keep.has(f)) rmSync(`${out}/${f}`);
  for (const shot of store.shots) {
    if (only.length && !only.includes(shot.file)) continue;
    const raw = [`raw/${set.name}/${shot.file}.png`, `raw/${shot.file}.png`].find((f) => existsSync(`store/${f}`));
    if (!raw) throw new Error(`no capture for ${shot.file}`);
    await page.goto(srv.url + 'store.json');
    await page.run(`(async () => { document.open(); document.write(${JSON.stringify(html(shot, srv.url + raw, set))}); document.close(); const i = document.querySelector('img'); await i.decode(); await document.fonts.ready; return 1; })()`);
    await page.sleep(150);
    const file = `${out}/${shot.file}.jpg`;
    await page.shot(file);
    const made = readFileSync(file), size = sizeOf(made);
    if (size.width !== set.width || size.height !== set.height) throw new Error(`${file} came out ${size.width} x ${size.height}`);
    console.log(file, `${Math.round(made.length / 1024)} KB`);
  }
  await page.close();
}
srv.close();

// What each picture shows, so the check can say when a screen has changed since.
const print = (f) => createHash('sha1').update(readFileSync(f, 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);
const made = {};
for (const s of store.shots) for (const f of store.features.find((x) => x.id === s.feature)?.screens ?? []) made[f] = print(f);
writeFileSync('store/screenshots/made.json', `${JSON.stringify({ made: new Date().toISOString().slice(0, 10), screens: made }, null, 1)}\n`);
