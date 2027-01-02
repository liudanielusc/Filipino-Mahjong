// Shared tables: what each device is told, who may move, and whole games over a real relay connection.
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error -- plain JavaScript, no types: the server is only used from Node
import { createRelay } from '../../relay/local.mjs';
import { aiAction } from '../../src/ai';
import { type Action, legalActions, seatsToAct } from '../../src/engine/hand';
import { applyMatchAction, createMatch, type MatchState } from '../../src/engine/match';
import { createRng } from '../../src/engine/rng';
import { SEATS, type Seat } from '../../src/engine/seating';
import { viewFor } from '../../src/engine/view';
import { memoryStore } from '../../src/persistence/storage';
import { PINOY_STANDARD, VISAYAN } from '../../src/rules/presets';
import { customizeRules } from '../../src/rules/merge';
import { GuestTable } from '../../src/room/guest';
import { HostTable, type HostedTable } from '../../src/room/host';
import { isCode, newCode, newSecret, readCode, relayUrl } from '../../src/room/link';
import { loadRoom, saveRoom } from '../../src/room/saved';
import { HOST_ID, computerTurn, join, leave, openRoom, play, playComputer, seatOf, start, updateFor } from '../../src/room/table';
import { fromView, matchFor } from '../../src/room/view';

const ONE_HAND = customizeRules(PINOY_STANDARD, { match: { length: 'hands', hands: 1 } }, { id: 'one', name: 'One hand' });
const G = (n: number) => `guest-000000000000${n}`;

/** Every position of a few whole games. */
function* positions(rules = PINOY_STANDARD, games = 3): Generator<MatchState> {
  for (let g = 0; g < games; g++) {
    let m = createMatch(customizeRules(rules, { match: { length: 'hands', hands: 2 } }), `room-${g}`);
    const rng = createRng(`room-ai-${g}`);
    while (m.phase !== 'matchOver') {
      yield m;
      const seat = m.phase === 'handOver' ? null : seatsToAct(m.hand, m.rules)[0]!;
      m = applyMatchAction(m, seat === null ? { type: 'nextHand' } : aiAction(m.hand, m.rules, seat, 'medium', rng)).match;
    }
  }
}

describe('what a player at a shared table is told', () => {
  it.each([['standard', PINOY_STANDARD], ['Visayan', VISAYAN]])('agrees with the view the AI is allowed, and hides the rest (%s)', (_n, rules) => {
    for (const m of positions(rules, 2)) {
      for (const seat of SEATS) {
        const told = matchFor(m, seat), may = viewFor(m.hand, seat);
        expect(told.hand.players[0]!.concealed).toEqual(may.myHand.concealed);
        for (const v of [1, 2, 3] as Seat[]) {
          const real = may.players[fromView(v, seat)]!, p = told.hand.players[v]!;
          expect(p.concealed.length).toBe(real.concealedCount);
          expect(p.concealed.every((t) => t < 0)).toBe(true);
          expect(p.discards).toEqual(real.discards);
          expect(p.flowers).toEqual(real.flowers);
          for (const [i, meld] of p.melds.entries()) if (meld.type !== 'secret') expect(meld.tiles).toEqual(real.melds[i]!.tiles);
            else expect(meld.tiles.every((t) => t < 0)).toBe(true);
        }
        expect(told.hand.drawnTile).toBe(may.drawnTile);
        expect(told.hand.wall.tiles).toEqual([]);
        expect(told.seed + told.actionLog.length).toBe('0');
        expect(Object.keys(told.hand.claim?.options ?? {}).every((k) => k === '0')).toBe(true); // who else could claim stays private
        expect(told.balances[0]).toBe(m.balances[seat]);
      }
    }
  });

  it('says whose turn it is, but not who is thinking about a claim', () => {
    let turns = 0, claims = 0;
    for (const m of positions(PINOY_STANDARD, 1)) {
      const r = { ...openRoom('Ana', m.rules, 'medium' as const), game: { match: m, aiRng: [1, 2, 3, 4] as const } };
      const waiting = SEATS.map((s) => updateFor(r, s).waiting);
      if (m.phase === 'playing' && m.hand.step === 'turn') {
        turns++;
        expect(waiting[m.hand.turn]).toBeNull();
        expect(waiting.filter((w) => w === null)).toHaveLength(1);
      } else {
        claims++;
        expect(waiting).toEqual([null, null, null, null]);
      }
    }
    expect(turns).toBeGreaterThan(20);
    expect(claims).toBeGreaterThan(1);
  });
});

describe('sitting down and getting up', () => {
  const open = () => openRoom('  Ana <b> ', ONE_HAND, 'easy');
  it('fills free seats, keeps names apart and turns a fifth person away', () => {
    let r = join(open(), G(1), 'Ana b')!;
    expect(r.seats.map((s) => s.name).slice(0, 2)).toEqual(['Ana b', 'Ana b 2']);
    r = join(join(r, G(2), '')!, G(3), 'A name that is far too long to fit')!;
    expect(r.seats[2]!.name).toBe('Player');
    expect(r.seats[3]!.name).toHaveLength(16);
    expect(join(r, G(4), 'Late')).toBeNull();
    expect(seatOf(leave(r, G(1)), G(1))).toBeNull(); // before the deal the seat is free again
  });

  it('plays for someone who dropped out and gives them their seat back', () => {
    let r = start(join(open(), G(1), 'Ben')!, 'away');
    while (computerTurn(r) || seatsToAct(r.game!.match.hand, ONE_HAND)[0] === 0) {
      const due = computerTurn(r);
      r = due ? playComputer(r, due.seat) : play(r, HOST_ID, aiAction(r.game!.match.hand, ONE_HAND, 0, 'easy', createRng('x')));
      if (r.game!.match.phase !== 'playing') throw new Error('the hand ended before Ben had to move');
    }
    expect(seatsToAct(r.game!.match.hand, ONE_HAND)).toContain(1);
    r = leave(r, G(1));
    expect(r.seats[1]).toMatchObject({ id: G(1), name: 'Ben', away: true });
    expect(computerTurn(r)).toEqual({ seat: 1, standIn: true });
    expect(playComputer(r, 1).game!.match.actionLog.length).toBe(r.game!.match.actionLog.length + 1);
    expect(join(r, G(1), 'Someone else')!.seats[1]).toMatchObject({ name: 'Ben', away: false });
  });

  it('ignores moves that are not legal, not theirs or not moves at all', () => {
    const r = start(join(open(), G(1), 'Ben')!, 'moves');
    const turn = r.game!.match.hand.turn;
    const good = legalActions(r.game!.match.hand, ONE_HAND, turn).find((a) => a.type === 'discard')!;
    for (const id of [HOST_ID, G(1)]) if (seatOf(r, id) !== turn) expect(play(r, id, good)).toBe(r);
    expect(play(r, 'stranger-0000000', good)).toBe(r);
    for (const junk of [{}, { type: 'discard' }, { type: 'chow' }, { type: 'chow', tiles: 7 }, { type: 'nextHand' }, { type: 'discard', tile: 999 }]) {
      expect(play(r, HOST_ID, junk as unknown as Action)).toBe(r);
    }
  });
});

describe('codes and addresses', () => {
  it('makes codes people can read out, and reads them back however they are typed', () => {
    for (let i = 0; i < 200; i++) expect(isCode(newCode())).toBe(true);
    expect(newSecret()).toMatch(/^[0-9a-f]{32}$/);
    expect(readCode(' ab-c d23 ')).toBe('ABCD23');
    expect(readCode('Come play! https://example.test/app/?table=ABCD23#x')).toBe('ABCD23');
  });
  it('has no shared tables unless the build names a relay', () => {
    expect(relayUrl(undefined)).toBeNull();
    expect(relayUrl('https://example.test')).toBeNull();
    expect(relayUrl('wss://example.test/')).toBe('wss://example.test');
    expect(relayUrl('same-origin', 'http://192.168.1.5:4175')).toBe('ws://192.168.1.5:4175');
  });
});

describe('over a real connection', () => {
  const stop: (() => void)[] = [];
  afterEach(() => stop.splice(0).forEach((f) => f()));
  const relay = async (): Promise<string> => {
    const server = createRelay() as import('node:http').Server;
    await new Promise<void>((ok) => void server.listen(0, '127.0.0.1', ok));
    stop.push(() => {
      server.closeAllConnections();
      server.close();
    });
    return `ws://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };
  const until = async (what: string, ok: () => boolean) => {
    for (const t0 = Date.now(); !ok(); ) {
      if (Date.now() - t0 > 40_000) throw new Error(`Timed out waiting for ${what}`);
      await new Promise((r) => setTimeout(r, 5));
    }
  };
  const PACE = { turn: 0, claim: 0, standIn: 30 };
  const host = (url: string, t: HostedTable) => {
    const h = new HostTable(url, t, () => undefined, PACE);
    stop.push(() => h.pause());
    return h;
  };
  /** A guest who plays from nothing but what the host sent. */
  const guest = (url: string, code: string, n: number, playing = true) => {
    const g: GuestTable = new GuestTable(url, { code, id: G(n), name: `Guest ${n}` }, (u) => {
      if (playing && u?.legal.length) queueMicrotask(() => g.act(u.legal.find((a) => a.type === 'selfDrawWin' || a.type === 'claimWin' || a.type === 'pass') ?? u.legal.at(-1)!));
    });
    stop.push(() => g.pause());
    return g;
  };

  it('plays a whole hand with three people and one computer, and everyone sees the same result', async () => {
    const url = await relay();
    const h = host(url, HostTable.create(newCode(), newSecret(), 'Ana', ONE_HAND, 'medium'));
    const code = h.table.code;
    const a = guest(url, code, 1), b = guest(url, code, 2);
    await until('both guests to sit down', () => seatOf(h.table.room, G(1)) !== null && seatOf(h.table.room, G(2)) !== null);
    await until('the lobby', () => a.update !== null && b.update !== null);
    expect(a.update!.match).toBeNull();
    h.start('over-the-wire');
    await until('the end of the hand', () => {
      const { match } = h.table.room.game!;
      if (match.phase === 'playing') {
        const mine = legalActions(match.hand, match.rules, 0);
        if (mine.length) h.act(mine.find((x) => x.type === 'pass') ?? mine.at(-1)!);
      }
      return match.phase !== 'playing';
    });
    await until('the result to arrive', () => a.update!.match!.phase !== 'playing' && b.update!.match!.phase !== 'playing');
    const real = h.table.room.game!.match;
    for (const [g, n] of [[a, 1], [b, 2]] as const) {
      const seat = seatOf(h.table.room, G(n))!;
      expect(g.update!.match!.balances[0]).toBe(real.balances[seat]);
      expect(g.update!.match!.history).toHaveLength(1);
      expect(g.update!.names[0]).toBe('You');
      expect(g.update!.names[(4 - seat) % 4]).toBe('Ana');
    }
  });

  it('survives the host closing and reopening the table, and a guest coming back', async () => {
    const url = await relay();
    const store = memoryStore();
    const first = host(url, HostTable.create(newCode(), newSecret(), 'Ana', ONE_HAND, 'easy'));
    const g = guest(url, first.table.code, 1, false);
    await until('the guest', () => seatOf(first.table.room, G(1)) === 1);
    first.start('reopen');
    await until('the deal', () => !!g.update?.match);
    saveRoom(store, { role: 'host', ...first.table });
    first.pause();
    await until('the guest to notice', () => g.state === 'hostAway');

    const saved = loadRoom(store)!;
    expect(saved.role).toBe('host');
    const again = host(url, saved as HostedTable);
    expect(again.table.room.seats[1]!.away).toBe(true);
    await until('the guest to be back', () => g.state === 'open' && !again.table.room.seats[1]!.away);

    g.pause();
    await until('the host to notice', () => again.table.room.seats[1]!.away);
    guest(url, first.table.code, 1, false);
    await until('the same seat', () => !again.table.room.seats[1]!.away);
    expect(again.table.room.seats[1]!.name).toBe('Guest 1');
  });

  it('turns away a wrong code, a second host and a fifth person', async () => {
    const url = await relay();
    const lost = guest(url, 'ZZZZZZ', 9);
    await until('no such table', () => lost.state === 'noTable');
    const h = host(url, HostTable.create('ABCD23', newSecret(), 'Ana', ONE_HAND, 'easy'));
    await until('the host', () => h.state === 'open');
    const thief = host(url, HostTable.create('ABCD23', newSecret(), 'Eve', ONE_HAND, 'easy'));
    await until('the refusal', () => thief.state === 'refused');
    for (const n of [1, 2, 3]) guest(url, 'ABCD23', n, false);
    await until('a full table', () => h.table.room.seats.every((s) => s.id !== null));
    const fifth = guest(url, 'ABCD23', 4, false);
    await until('the fifth to be told', () => fifth.state === 'full');
    h.end();
  });

  it('throws away a damaged saved table', () => {
    for (const bad of ['{', '{"code":"ABCD23","role":"host"}', '{"code":"nope","role":"guest","id":"x","name":"y"}', 'null']) {
      const store = memoryStore({ 'pinoy-mahjong.room.v1': bad });
      expect(loadRoom(store)).toBeNull();
      expect(store.get('pinoy-mahjong.room.v1')).toBeNull();
    }
  });
});
