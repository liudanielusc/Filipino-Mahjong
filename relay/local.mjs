// The relay as a small server with no packages: `npm run table-night` runs it on a computer at home and also serves the
// game, so every phone on the same Wi-Fi can open it in the browser. The browser tests use it too.
//
//   node relay/local.mjs [--port 4175] [--app dist-table]

import { createHash } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CLOSE, MAX_MESSAGE, admit, closed, opened, parseAddress, received } from './core.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };
const FORGET_AFTER = 12 * 60 * 60 * 1000;

/** The receiving and sending half of RFC 6455 that this needs: text messages, ping, close. */
class Socket {
  constructor(raw, onText, onClose) {
    this.raw = raw;
    this.open = true;
    let buf = Buffer.alloc(0);
    let parts = [];
    const end = () => {
      if (!this.open) return;
      this.open = false;
      raw.destroy();
      onClose();
    };
    raw.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (this.open && buf.length >= 2) {
        const fin = buf[0] & 0x80, op = buf[0] & 0x0f;
        let len = buf[1] & 0x7f, at = 2;
        if (len === 126) {
          if (buf.length < 4) return;
          len = buf.readUInt16BE(2);
          at = 4;
        } else if (len === 127) {
          if (buf.length < 10) return;
          const big = buf.readBigUInt64BE(2);
          if (big > BigInt(MAX_MESSAGE * 4)) return this.close(CLOSE.TOO_BIG, 'message too big');
          len = Number(big);
          at = 10;
        }
        if (!(buf[1] & 0x80)) return this.close(1002, 'unmasked');
        if (buf.length < at + 4 + len) return;
        const mask = buf.subarray(at, at + 4), body = Buffer.from(buf.subarray(at + 4, at + 4 + len));
        for (let i = 0; i < len; i++) body[i] ^= mask[i & 3];
        buf = buf.subarray(at + 4 + len);
        if (op === 8) return end();
        if (op === 9) this.frame(10, body);
        else if (op === 0 || op === 1) {
          parts.push(body);
          if (parts.reduce((n, p) => n + p.length, 0) > MAX_MESSAGE * 4) return this.close(CLOSE.TOO_BIG, 'message too big');
          if (fin) {
            const text = Buffer.concat(parts).toString('utf8');
            parts = [];
            onText(text);
          }
        } else if (op !== 10) return this.close(1003, 'text only');
      }
    });
    raw.on('close', end);
    raw.on('error', end);
    this.end = end;
  }
  frame(op, body) {
    const head = body.length < 126 ? Buffer.from([0x80 | op, body.length]) : body.length < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
    if (body.length >= 126 && body.length < 65536) {
      head[0] = 0x80 | op;
      head[1] = 126;
      head.writeUInt16BE(body.length, 2);
    } else if (body.length >= 65536) {
      head[0] = 0x80 | op;
      head[1] = 127;
      head.writeBigUInt64BE(BigInt(body.length), 2);
    }
    this.raw.write(Buffer.concat([head, body]));
  }
  send(text) {
    if (this.open) this.frame(1, Buffer.from(text));
  }
  close(code, reason) {
    if (!this.open) return;
    const body = Buffer.alloc(2 + Buffer.byteLength(reason));
    body.writeUInt16BE(code, 0);
    body.write(reason, 2);
    this.frame(8, body);
    this.raw.end();
    this.end();
  }
}

class LocalRoom {
  constructor() {
    this.secret = null;
    this.list = []; // { socket, tags, id, role }
    this.used = Date.now();
  }
  key() { return this.secret; }
  setKey(k) { this.secret = k; }
  sockets(tag) { return this.list.filter((e) => e.tags.includes(tag)).map((e) => e.socket); }
  guestIds() { return [...new Set(this.list.filter((e) => e.role === 'guest').map((e) => e.id))]; }
}

export function createRelay({ app = null } = {}) {
  const rooms = new Map();
  const root = app && resolve(app);
  const server = createServer((req, res) => {
    if (!root || (req.method !== 'GET' && req.method !== 'HEAD')) {
      res.writeHead(root ? 405 : 404).end();
      return;
    }
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = normalize(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) file = root;
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    createReadStream(file).pipe(res);
  });

  server.on('upgrade', async (req, raw) => {
    const who = parseAddress(req.url);
    const wsKey = req.headers['sec-websocket-key'];
    if (!who || !wsKey) {
      raw.end('HTTP/1.1 400 Bad Request\r\n\r\n');
      return;
    }
    for (const [code, r] of rooms) if (!r.list.length && Date.now() - r.used > FORGET_AFTER) rooms.delete(code);
    const room = rooms.get(who.code) ?? new LocalRoom();
    const verdict = await admit(room, who);
    raw.setNoDelay(true);
    raw.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(`${wsKey}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`);
    const entry = { tags: verdict.tags ?? [], id: who.id, role: who.role };
    entry.socket = new Socket(raw, (text) => received(room, entry.socket, who, text), () => {
      if (!room.list.includes(entry)) return;
      room.list = room.list.filter((e) => e !== entry);
      room.used = Date.now();
      closed(room, who);
    });
    if (verdict.refuse) return entry.socket.close(verdict.refuse, 'refused');
    rooms.set(who.code, room);
    room.list.push(entry);
    opened(room, entry.socket, who, verdict.replaces);
  });
  return server;
}

/** Addresses on the home network that phones can open. */
export const lanAddresses = (port) => Object.values(networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => `http://${n.address}:${port}`);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (name, or) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : or);
  const port = Number(arg('--port', '4175'));
  createRelay({ app: arg('--app', null) }).listen(port, () => console.log(`Table server ready on port ${port}`));
}
