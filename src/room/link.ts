// A connection to the relay that looks after itself: it reconnects with growing pauses, keeps quiet lines open, and gives
// up only for reasons that trying again cannot cure.

import { CLOSE, CODE } from '../../relay/core.mjs';

export const isCode = (s: string): boolean => CODE.test(s);
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const random = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));
/** Codes are short because people read them out; 31 letters leave 887 million of them. */
export const newCode = (): string => {
  let out = '';
  while (out.length < 6) for (const b of random(12)) if (b < 248 && out.length < 6) out += LETTERS[b % 31];
  return out;
};
export const newSecret = (): string => [...random(16)].map((b) => b.toString(16).padStart(2, '0')).join('');
/** What someone typed or pasted, as a code: an invitation link works too. */
export const readCode = (typed: string): string => (/[?&]table=([^&#\s]+)/.exec(typed)?.[1] ?? typed).toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Where the relay is, or null when this build has none. `same-origin` means the server that served the page. */
export function relayUrl(setting: string | undefined = import.meta.env.VITE_RELAY_URL, origin = typeof location === 'undefined' ? '' : location.origin): string | null {
  if (!setting) return null;
  const base = setting === 'same-origin' ? origin.replace(/^http/, 'ws') : setting;
  return /^wss?:\/\//.test(base) ? base.replace(/\/$/, '') : null;
}

export type LinkState = 'connecting' | 'open' | 'lost' | 'noTable' | 'full' | 'replaced' | 'refused';
const FINAL: Record<number, LinkState> = { [CLOSE.NO_TABLE]: 'noTable', [CLOSE.FULL]: 'full', [CLOSE.REPLACED]: 'replaced', [CLOSE.NOT_HOST]: 'refused' };
const PING = 25_000;

export interface Link {
  send(value: unknown): void;
  /** Try again now, for instance when the app comes back to the front. */
  wake(): void;
  close(): void;
}

export function openLink(opts: { url: string; code: string; role: 'host' | 'guest'; id: string; onMessage: (value: Record<string, unknown>) => void; onState: (s: LinkState) => void }): Link {
  let ws: WebSocket | null = null;
  let tries = 0;
  let done = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;

  const connect = () => {
    clearTimeout(retry);
    if (done) return;
    const mine = new WebSocket(`${opts.url}/room/${opts.code}?role=${opts.role}&id=${opts.id}`);
    ws = mine;
    mine.onopen = () => {
      tries = 0;
      opts.onState('open');
      clearInterval(ping);
      ping = setInterval(() => mine.readyState === 1 && mine.send('{"ping":1}'), PING);
    };
    mine.onmessage = (e) => {
      if (ws !== mine || done) return;
      try {
        const v = JSON.parse(String(e.data)) as unknown;
        if (v && typeof v === 'object') opts.onMessage(v as Record<string, unknown>);
      } catch {
        /* not ours */
      }
    };
    mine.onclose = (e) => {
      if (ws !== mine || done) return;
      clearInterval(ping);
      const why = FINAL[e.code];
      if (why) {
        done = true;
        opts.onState(why);
        return;
      }
      opts.onState('lost');
      retry = setTimeout(connect, Math.min(10_000, 500 * 2 ** tries++));
    };
  };
  opts.onState('connecting');
  connect();
  return {
    send: (v) => {
      if (ws?.readyState === 1) ws.send(JSON.stringify(v));
    },
    wake: () => {
      if (!done && ws && ws.readyState > 1) connect();
    },
    close: () => {
      done = true;
      clearTimeout(retry);
      clearInterval(ping);
      ws?.close();
    },
  };
}
