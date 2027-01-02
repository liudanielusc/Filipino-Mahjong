// The relay: it passes messages between the one device that hosts a table and the devices that joined it. It knows
// nothing about mahjong, keeps no messages, and never looks inside them. The same code runs under Node (local.mjs) and
// on Cloudflare (cloudflare.mjs); each supplies a `room` that can list its open sockets and remember one key.
//
//   room.key() / room.setKey(k)      the host's secret: whoever opened the table first, and only they, can reopen it
//   room.sockets(tag)                open sockets tagged 'host', 'guest' or 'guest:<id>'
//   room.guestIds()                  the ids of the open guest sockets
//   socket.send(text), socket.close(code, reason)

export const CLOSE = { NO_TABLE: 4001, NOT_HOST: 4003, TOO_BIG: 4008, FULL: 4009, REPLACED: 4010, BAD: 4400 };
export const MAX_MESSAGE = 128 * 1024;
export const MAX_GUESTS = 8;
/** Letters and digits that can't be mistaken for one another when read out loud. */
export const CODE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;
const ID = /^[A-Za-z0-9_-]{16,64}$/;

/** Read /room/CODE?role=…&id=… out of a URL, or null when it is not a table address. */
export function parseAddress(url) {
  const u = new URL(url, 'http://relay');
  const m = /^\/room\/([^/]+)$/.exec(u.pathname);
  if (!m || !CODE.test(m[1])) return null;
  const role = u.searchParams.get('role');
  const id = u.searchParams.get('id') ?? '';
  if ((role !== 'host' && role !== 'guest') || !ID.test(id)) return null;
  return { code: m[1], role, id };
}

const send = (socket, value) => {
  try {
    socket.send(JSON.stringify(value));
  } catch {
    /* a socket that is closing: its close event follows */
  }
};
const close = (socket, code, reason) => {
  try {
    socket.close(code, reason);
  } catch {
    /* already closed */
  }
};

/** Call before accepting. Returns the tags for the socket, or the reason to turn it away. */
export async function admit(room, { role, id }) {
  const key = await room.key();
  if (role === 'host') {
    if (key && key !== id) return { refuse: CLOSE.NOT_HOST };
    if (!key) await room.setKey(id);
    return { tags: ['host'], replaces: room.sockets('host') };
  }
  if (!key) return { refuse: CLOSE.NO_TABLE };
  const before = room.sockets(`guest:${id}`);
  if (!before.length && room.sockets('guest').length >= MAX_GUESTS) return { refuse: CLOSE.FULL };
  return { tags: ['guest', `guest:${id}`], replaces: before };
}

/** Call once the socket is open and tagged. */
export function opened(room, socket, { role, id }, replaces) {
  for (const old of replaces) close(old, CLOSE.REPLACED, 'opened elsewhere');
  if (role === 'host') {
    for (const g of room.sockets('guest')) send(g, { host: true });
    // the host learns who is already waiting, so a reopened table fills up again by itself
    for (const other of room.guestIds()) send(socket, { joined: other });
  } else {
    send(socket, { host: room.sockets('host').length > 0 });
    for (const h of room.sockets('host')) send(h, { joined: id });
  }
}

export function received(room, socket, { role, id }, text) {
  if (typeof text !== 'string' || text.length > MAX_MESSAGE) return close(socket, CLOSE.TOO_BIG, 'message too big');
  let msg;
  try {
    msg = JSON.parse(text);
  } catch {
    return close(socket, CLOSE.BAD, 'not JSON');
  }
  if (!msg || typeof msg !== 'object') return close(socket, CLOSE.BAD, 'not an object');
  if (msg.ping) return send(socket, { pong: true });
  if (role === 'host') {
    const to = typeof msg.to === 'string' ? room.sockets(`guest:${msg.to}`) : [];
    for (const g of to) send(g, { data: msg.data });
  } else {
    for (const h of room.sockets('host')) send(h, { from: id, data: msg.data });
  }
}

/** Call once a socket is gone. Nothing is said when the same person is already back on a newer socket. */
export function closed(room, { role, id }) {
  if (role === 'host') {
    if (!room.sockets('host').length) for (const g of room.sockets('guest')) send(g, { host: false });
  } else if (!room.sockets(`guest:${id}`).length) {
    for (const h of room.sockets('host')) send(h, { left: id });
  }
}
