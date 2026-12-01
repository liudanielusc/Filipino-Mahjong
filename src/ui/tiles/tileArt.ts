// SVG tile faces (viewBox 60×80), drawn in code so they stay crisp at any size and no licensed art
// is needed. Ported from the hk-mahjong project; kinds follow src/rules/catalog.ts.

import { KINDS, type Kind, isSuited, rankOf, suitOf } from '../../rules/catalog';

const BLUE = '#1f4e9c', GREEN = '#137a3b', RED = '#c0262d', INK = '#1b2440', IVORY = '#fffaf0', AMBER = '#d4881c';
const SERIF = "'Noto Serif TC','Songti TC','PMingLiU','MingLiU','SimSun',serif";
const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

const text = (x: number, y: number, size: number, fill: string, str: string, weight = 700) =>
  `<text x="${x}" y="${y}" font-family="${SERIF}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="middle">${str}</text>`;

function dot(cx: number, cy: number, r: number, color: string): string {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r * 0.74}" fill="${IVORY}"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r * 0.56}" fill="${color}"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r * 0.22}" fill="${IVORY}"/>`;
}

const DOTS: Record<number, [number, number, number, string][]> = {
  1: [[30, 40, 19, 'big']],
  2: [[30, 21, 11, GREEN], [30, 59, 11, BLUE]],
  3: [[15, 15, 9.5, BLUE], [30, 40, 9.5, RED], [45, 65, 9.5, GREEN]],
  4: [[18, 21, 10, BLUE], [42, 21, 10, GREEN], [18, 59, 10, GREEN], [42, 59, 10, BLUE]],
  5: [[16, 17, 9, BLUE], [44, 17, 9, GREEN], [30, 40, 9, RED], [16, 63, 9, GREEN], [44, 63, 9, BLUE]],
  6: [[19, 14, 8.5, GREEN], [41, 14, 8.5, GREEN], [19, 42, 8.5, RED], [41, 42, 8.5, RED], [19, 65, 8.5, RED], [41, 65, 8.5, RED]],
  7: [[13, 11, 7.2, GREEN], [30, 21, 7.2, GREEN], [47, 31, 7.2, GREEN], [19, 50, 7.5, RED], [41, 50, 7.5, RED], [19, 68, 7.5, RED], [41, 68, 7.5, RED]],
  8: [[19, 11, 7.8, BLUE], [41, 11, 7.8, BLUE], [19, 30, 7.8, BLUE], [41, 30, 7.8, BLUE], [19, 50, 7.8, BLUE], [41, 50, 7.8, BLUE], [19, 69, 7.8, BLUE], [41, 69, 7.8, BLUE]],
  9: [[13, 14, 7.3, BLUE], [30, 14, 7.3, BLUE], [47, 14, 7.3, BLUE], [13, 40, 7.3, RED], [30, 40, 7.3, RED], [47, 40, 7.3, RED], [13, 66, 7.3, GREEN], [30, 66, 7.3, GREEN], [47, 66, 7.3, GREEN]],
};

function dotsFace(n: number): string {
  return DOTS[n]!.map(([x, y, r, c]) => {
    if (c !== 'big') return dot(x, y, r, c);
    let s = `<circle cx="${x}" cy="${y}" r="${r}" fill="${GREEN}"/><circle cx="${x}" cy="${y}" r="${r - 3}" fill="${IVORY}"/>`;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      s += `<circle cx="${(x + Math.cos(a) * (r - 6.5)).toFixed(2)}" cy="${(y + Math.sin(a) * (r - 6.5)).toFixed(2)}" r="2.1" fill="${BLUE}"/>`;
    }
    return s + `<circle cx="${x}" cy="${y}" r="8.5" fill="${RED}"/><circle cx="${x}" cy="${y}" r="5.2" fill="${IVORY}"/><circle cx="${x}" cy="${y}" r="3" fill="${RED}"/>`;
  }).join('');
}

function stick(cx: number, cy: number, h: number, color: string, rot = 0): string {
  const w = 6.4, y0 = cy - h / 2;
  const t = rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : '';
  return `<g${t}><rect x="${cx - w / 2}" y="${y0}" width="${w}" height="${h}" rx="3" fill="${color}"/>` +
    `<rect x="${cx - w / 2 - 0.8}" y="${cy - 1.2}" width="${w + 1.6}" height="2.4" rx="1.2" fill="${color}"/>` +
    `<rect x="${cx - w / 2 - 0.6}" y="${y0 + 1.5}" width="${w + 1.2}" height="1.8" rx="0.9" fill="${color}"/>` +
    `<rect x="${cx - w / 2 - 0.6}" y="${y0 + h - 3.3}" width="${w + 1.2}" height="1.8" rx="0.9" fill="${color}"/>` +
    `<line x1="${cx}" y1="${y0 + 3.5}" x2="${cx}" y2="${y0 + h - 3.5}" stroke="${IVORY}" stroke-width="1" opacity=".55"/></g>`;
}

function bambooFace(n: number): string {
  const G = GREEN, Rd = RED, B = BLUE;
  switch (n) {
    case 1:
      return `<path d="M14 66 Q8 52 16 44" stroke="${B}" stroke-width="3.2" fill="none" stroke-linecap="round"/>` +
        `<path d="M18 68 Q12 50 22 40" stroke="${G}" stroke-width="3.2" fill="none" stroke-linecap="round"/>` +
        `<path d="M23 70 Q18 54 27 44" stroke="${Rd}" stroke-width="3.2" fill="none" stroke-linecap="round"/>` +
        `<ellipse cx="33" cy="46" rx="11" ry="14" fill="${G}"/>` +
        `<path d="M28 42 Q34 50 30 58" stroke="${IVORY}" stroke-width="1.6" fill="none" opacity=".7"/>` +
        `<circle cx="40" cy="25" r="7.5" fill="${Rd}"/><circle cx="42.5" cy="23.5" r="1.8" fill="${IVORY}"/>` +
        `<path d="M47 25 L54 27 L47 29 Z" fill="${AMBER}"/>` +
        `<path d="M37 18 Q36 11 41 9 M40 18 Q41 12 46 12" stroke="${B}" stroke-width="2" fill="none" stroke-linecap="round"/>` +
        `<line x1="31" y1="59" x2="29" y2="70" stroke="${Rd}" stroke-width="2"/><line x1="36" y1="59" x2="37" y2="70" stroke="${Rd}" stroke-width="2"/>`;
    case 2: return stick(30, 21, 26, B) + stick(30, 59, 26, G);
    case 3: return stick(30, 21, 26, B) + stick(18, 59, 26, G) + stick(42, 59, 26, G);
    case 4: return stick(19, 21, 26, B) + stick(41, 21, 26, G) + stick(19, 59, 26, G) + stick(41, 59, 26, B);
    case 5: return stick(15, 21, 26, G) + stick(45, 21, 26, B) + stick(30, 40, 26, Rd) + stick(15, 59, 26, B) + stick(45, 59, 26, G);
    case 6: return [14, 30, 46].map((x) => stick(x, 21, 26, G)).join('') + [14, 30, 46].map((x) => stick(x, 59, 26, B)).join('');
    case 7: return stick(30, 13, 18, Rd) + [14, 30, 46].map((x) => stick(x, 40, 18, G)).join('') + [14, 30, 46].map((x) => stick(x, 66, 18, B)).join('');
    case 8:
      return stick(10, 21, 26, G) + stick(23, 21, 26, G, 28) + stick(37, 21, 26, G, -28) + stick(50, 21, 26, G) +
        stick(10, 59, 26, B) + stick(23, 59, 26, B, -28) + stick(37, 59, 26, B, 28) + stick(50, 59, 26, B);
    case 9: return [13, 40, 67].map((y) => stick(14, y, 18, G) + stick(30, y, 18, Rd) + stick(46, y, 18, B)).join('');
  }
  return '';
}

function faceFor(k: Kind): string {
  if (isSuited(k)) {
    const s = suitOf(k), n = rankOf(k);
    if (s === 'm') return text(30, 36, 31, INK, CN_NUM[n - 1]!) + text(30, 73, 33, RED, '萬');
    if (s === 'p') return dotsFace(n);
    return bambooFace(n);
  }
  if (k <= 30) return text(30, 57, 44, INK, KINDS[k]!.glyph);
  if (k === 31) return text(30, 57, 46, RED, '中');
  if (k === 32) return text(30, 57, 46, GREEN, '發');
  if (k === 33) {
    return `<rect x="9" y="11" width="42" height="58" rx="4" fill="none" stroke="${BLUE}" stroke-width="4"/>` +
      `<rect x="15" y="17" width="30" height="46" rx="2" fill="none" stroke="${BLUE}" stroke-width="1.5"/>`;
  }
  const i = k - 34;
  const season = i >= 4;
  const colors = season ? [GREEN, RED, AMBER, BLUE] : [RED, '#7b3fa0', GREEN, AMBER];
  const c = colors[i % 4]!;
  return `<rect x="5" y="5" width="15" height="17" rx="3" fill="${season ? BLUE : RED}"/>` +
    text(12.5, 18.5, 13, IVORY, String((i % 4) + 1), 800) +
    text(33, 60, 36, c, KINDS[k]!.glyph) +
    `<circle cx="48" cy="15" r="4.2" fill="${c}" opacity=".85"/><circle cx="48" cy="15" r="1.7" fill="${IVORY}"/>` +
    `<path d="M8 72 Q30 64 52 72" stroke="${c}" stroke-width="1.6" fill="none" opacity=".6"/>`;
}

const urlCache = new Map<Kind, string>();

/**
 * The face as a CSS `url(data:…)` for background-image. Faces are images, not DOM text, so the
 * glyphs never compete with the tile's spoken name and no markup is injected into the page.
 */
export function tileFaceUrl(k: Kind): string {
  let u = urlCache.get(k);
  if (!u) {
    u = `url("data:image/svg+xml,${encodeURIComponent(tileSvg(k))}")`;
    urlCache.set(k, u);
  }
  return u;
}

const cache = new Map<Kind, string>();

/** Inner SVG markup for a tile face (static and generated here, so safe to inject). */
export function tileSvg(k: Kind): string {
  let s = cache.get(k);
  if (!s) {
    s = `<svg viewBox="0 0 60 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${faceFor(k)}</svg>`;
    cache.set(k, s);
  }
  return s;
}
