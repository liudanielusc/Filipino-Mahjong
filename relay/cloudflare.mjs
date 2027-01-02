// The relay on Cloudflare Workers: one Durable Object per table code. Sockets hibernate, so a quiet table costs nothing.
// See relay/README.md for how to put it online. Nothing here runs until someone deploys it.

import { DurableObject } from 'cloudflare:workers';
import { admit, closed, opened, parseAddress, received } from './core.mjs';

const FORGET_AFTER = 24 * 60 * 60 * 1000;

export class Table extends DurableObject {
  key() { return this.ctx.storage.get('key'); }
  async setKey(k) { await this.ctx.storage.put('key', k); }
  sockets(tag) { return this.ctx.getWebSockets(tag).filter((s) => s.readyState === 1 && s !== this.closing); }
  guestIds() { return [...new Set(this.sockets('guest').map((s) => s.deserializeAttachment().id))]; }

  async fetch(request) {
    const who = parseAddress(request.url);
    const [client, server] = Object.values(new WebSocketPair());
    const verdict = await admit(this, who);
    if (verdict.refuse) {
      server.accept();
      server.close(verdict.refuse, 'refused');
      return new Response(null, { status: 101, webSocket: client });
    }
    this.ctx.acceptWebSocket(server, verdict.tags);
    server.serializeAttachment(who);
    await this.ctx.storage.setAlarm(Date.now() + FORGET_AFTER);
    opened(this, server, who, verdict.replaces);
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, text) { received(this, ws, ws.deserializeAttachment(), text); }
  webSocketClose(ws) { this.gone(ws); }
  webSocketError(ws) { this.gone(ws); }
  gone(ws) {
    this.closing = ws;
    closed(this, ws.deserializeAttachment());
    this.closing = null;
  }
  async alarm() {
    if (this.ctx.getWebSockets().length) await this.ctx.storage.setAlarm(Date.now() + FORGET_AFTER);
    else await this.ctx.storage.deleteAll();
  }
}

export default {
  fetch(request, env) {
    const who = parseAddress(request.url);
    if (!who || request.headers.get('Upgrade') !== 'websocket') return new Response('Not found', { status: 404 });
    return env.TABLES.get(env.TABLES.idFromName(who.code)).fetch(request);
  },
};
