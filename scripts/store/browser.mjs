// A small headless-Chrome driver for the store pictures. No packages: it speaks the DevTools protocol over Node's own WebSocket.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.pdf': 'application/pdf', '.wasm': 'application/wasm' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function serve(folder) {
  const root = resolve(folder);
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    const file = normalize(join(root, decodeURIComponent(path.endsWith('/') ? `${path}index.html` : path)));
    if (!file.startsWith(root)) return void res.writeHead(403).end();
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

function findChrome() {
  return [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
}

/** Opens one page. `width` x `height` are iPhone points; pictures come out at three times that. */
export async function open({ width, height, scale = 3, mobile = true, dark = false }) {
  const exe = findChrome();
  if (!exe) throw new Error('No Chrome or Edge found. Set CHROME_PATH.');
  const dir = await mkdtemp(join(tmpdir(), 'store-shots-'));
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', '--force-color-profile=srgb', '--font-render-hinting=none', '--lang=en-US', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });
  let port;
  for (let i = 0; i < 150 && !port; i++) { await sleep(100); port = await readFile(join(dir, 'DevToolsActivePort'), 'utf8').then((s) => s.split('\n')[0]).catch(() => undefined); }
  if (!port) throw new Error('Chrome did not start');
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const waiting = new Map(), errors = [];
  let loaded = () => {};
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); return m.error ? w[1](new Error(m.error.message)) : w[0](m.result); }
    if (m.method === 'Page.loadEventFired') loaded();
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Page.javascriptDialogOpening') void send('Page.handleJavaScriptDialog', { accept: true });
  };
  const send = (method, params = {}) => new Promise((res, rej) => { waiting.set(++id, [res, rej]); ws.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable');
  await send('Runtime.enable');
  const size = (w, h, s = scale) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: s, mobile });
  await size(width, height);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Emulation.setTimezoneOverride', { timezoneId: 'America/Los_Angeles' });

  const run = async (code) => {
    const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const until = async (code, what = code, ms = 30_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await run(`!!(${code})`)) return;
    throw new Error(`Timed out waiting for ${what}. On the page: ${(await run('document.body.innerText')).slice(0, 600)}`);
  };
  // Finds a control by what it says (its label or its text), the way a person would. A string starting with "css:" is a selector.
  const FIND = `window.__find = (q, tag = 'button,a,[role=button],[role=tab],summary,label,input,select') => {
    if (q.startsWith('css:')) return document.querySelector(q.slice(4));
    const seen = (e) => e.getClientRects().length > 0, name = (e) => (e.getAttribute('aria-label') || e.labels?.[0]?.innerText || e.innerText || e.value || '').replace(/\\s+/g, ' ').trim();
    const all = [...document.querySelectorAll(tag)].filter(seen);
    return all.find((e) => name(e) === q) || all.find((e) => name(e).startsWith(q)) || all.find((e) => name(e).includes(q)) || null; };`;
  await send('Page.addScriptToEvaluateOnNewDocument', { source: FIND });
  const page = {
    errors, send, run, sleep, until, size,
    async goto(url) { const done = new Promise((r) => { loaded = r; }); await send('Page.navigate', { url }); await done; await run(FIND); await sleep(300); },
    see: (text, ms) => until(`document.body.innerText.toLowerCase().includes(${JSON.stringify(text.toLowerCase())})`, `"${text}"`, ms),
    async tap(q) { await until(`__find(${JSON.stringify(q)})`, `a control called "${q}"`); await run(`(() => { const e = __find(${JSON.stringify(q)}); e.scrollIntoView({ block: 'center' }); e.click(); })()`); await sleep(350); },
    async type(q, value) {
      await until(`__find(${JSON.stringify(q)}, 'input,textarea,select')`, `a field called "${q}"`);
      await run(`(() => { const e = __find(${JSON.stringify(q)}, 'input,textarea,select'); const p = Object.getPrototypeOf(e); Object.getOwnPropertyDescriptor(p, 'value').set.call(e, ${JSON.stringify(String(value))}); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); })()`);
      await sleep(150);
    },
    /** Hands files to an <input type=file>. */
    async upload(selector, files) {
      const { root } = await send('DOM.getDocument', {});
      const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector });
      await send('DOM.setFileInputFiles', { nodeId, files: files.map((f) => resolve(f)) });
      await sleep(400);
    },
    /** Puts the heading or element whose text starts with this at the top of the picture, `gap` points down. */
    async scrollTo(q, gap = 12) {
      await run(`(() => { const q = ${JSON.stringify(q)}; const e = q.startsWith('css:') ? document.querySelector(q.slice(4)) : [...document.querySelectorAll('h1,h2,h3,h4,legend,summary,caption,th,p,b,strong,label,span,div')].filter((x) => x.getClientRects().length && x.innerText?.trim().startsWith(q)).pop();
        if (!e) throw new Error('nothing to scroll to: ' + q);
        let box = e.parentElement; while (box && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
        const s = box ?? document.scrollingElement, top = e.getBoundingClientRect().top - (box ? box.getBoundingClientRect().top : 0);
        document.documentElement.style.scrollBehavior = 'auto'; s.scrollTop += top - ${gap}; })()`);
      await sleep(250);
    },
    /** Makes every page opened after this believe it is that moment, so daily problems and dates come out the same each time. */
    today: (iso) => send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const R = Date, off = R.parse(${JSON.stringify(iso)}) - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })()` }),
    text: () => run('document.body.innerText'),
    async shot(file, { full = false } = {}) {
      await run('document.fonts.ready.then(() => 1)');
      let clip;
      if (full) { const { cssContentSize: c } = await send('Page.getLayoutMetrics'); clip = { x: 0, y: 0, width: c.width, height: Math.min(c.height, 5000), scale: 1 }; }
      const { data } = await send('Page.captureScreenshot', { ...(/\.jpg$/.test(file) ? { format: 'jpeg', quality: 94 } : { format: 'png' }), captureBeyondViewport: full, ...(clip ? { clip } : {}) });
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, Buffer.from(data, 'base64'));
    },
    async close() { try { ws.close(); } catch { /* gone */ } proc.kill(); await sleep(300); await rm(dir, { recursive: true, force: true }).catch(() => {}); },
  };
  return page;
}
