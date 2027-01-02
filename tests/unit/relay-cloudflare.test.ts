// The Cloudflare half of the relay against a small stand-in for the Workers runtime. What the relay does is tested
// over real connections in room.test.ts; this checks that the adapter feeds it correctly.
import { beforeAll, describe, expect, it, vi } from 'vitest';

class Sock {
  readyState = 1;
  sent: string[] = [];
  closedWith: number | null = null;
  tags: string[] = [];
  private att: unknown;
  accept() {}
  send(t: string) { this.sent.push(t); }
  close(code: number) { this.readyState = 3; this.closedWith = code; }
  serializeAttachment(v: unknown) { this.att = structuredClone(v); }
  deserializeAttachment() { return this.att; }
}
vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(public ctx: unknown, public env: unknown) {} } }));

const host = 'h'.repeat(32), guest = 'g'.repeat(32);
let mod: any;
const pairs: Sock[] = [];
beforeAll(async () => {
  vi.stubGlobal('WebSocketPair', class { 0 = new Sock(); 1 = new Sock(); constructor() { pairs.push(this[1]); } });
  vi.stubGlobal('Response', class { constructor(public body: unknown, public init: { status: number }) {} get status() { return this.init.status; } });
  // @ts-expect-error -- plain JavaScript for the Workers runtime
  mod = await import('../../relay/cloudflare.mjs');
});

describe('the relay on Cloudflare', () => {
  it('passes messages between host and guest, keeps the table key, and forgets an empty table', async () => {
    const kept = new Map<string, unknown>();
    const open: Sock[] = [];
    const ctx = {
      storage: { get: async (k: string) => kept.get(k), put: async (k: string, v: unknown) => void kept.set(k, v), setAlarm: async (t: number) => void kept.set('alarm', t), deleteAll: async () => kept.clear() },
      acceptWebSocket: (s: Sock, tags: string[]) => { s.tags = tags; open.push(s); },
      getWebSockets: (tag?: string) => open.filter((s) => s.readyState === 1 && (!tag || s.tags.includes(tag))),
    };
    const table = new mod.Table(ctx, {});
    const env = { TABLES: { idFromName: (n: string) => n, get: () => table } };
    const call = async (role: string, id: string) => {
      const res = await mod.default.fetch({ url: `https://relay.test/room/ABCD23?role=${role}&id=${id}`, headers: new Headers({ Upgrade: 'websocket' }) }, env);
      expect(res.status).toBe(101);
      return pairs.at(-1)!;
    };
    expect((await call('guest', guest)).closedWith).toBe(4001); // nobody has opened the table yet
    const h = await call('host', host);
    expect((await call('host', 'x'.repeat(32))).closedWith).toBe(4003);
    const g = await call('guest', guest);
    expect(JSON.parse(h.sent.at(-1)!)).toEqual({ joined: guest });
    table.webSocketMessage(g, '{"data":{"t":"hello"}}');
    expect(JSON.parse(h.sent.at(-1)!)).toEqual({ from: guest, data: { t: 'hello' } });
    table.webSocketMessage(h, JSON.stringify({ to: guest, data: 7 }));
    expect(JSON.parse(g.sent.at(-1)!)).toEqual({ data: 7 });
    table.webSocketClose(g); // the runtime still lists the socket while it closes
    expect(JSON.parse(h.sent.at(-1)!)).toEqual({ left: guest });
    g.readyState = 3;
    await table.alarm();
    expect(kept.get('key')).toBe(host);
    h.readyState = 3;
    await table.alarm();
    expect(kept.size).toBe(0);
  });
  it('answers nothing else', async () => {
    for (const url of ['https://relay.test/', 'https://relay.test/room/abc?role=host&id=x', `https://relay.test/room/ABCD23?role=king&id=${host}`]) {
      expect((await mod.default.fetch({ url, headers: new Headers({ Upgrade: 'websocket' }) }, {})).status).toBe(404);
    }
  });
});
