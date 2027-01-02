// The host's side of a shared table: owns the Room, answers the other devices and moves the computer seats.

import type { Difficulty } from '../ai';
import type { Action } from '../engine/hand';
import type { RulesConfig } from '../rules/schema';
import { type Link, type LinkState, openLink } from './link';
import { type Room, HOST_ID, computerTurn, dealNext, join, leave, openRoom, play, playComputer, seatOf, start, updateFor } from './table';

export interface HostedTable {
  code: string;
  secret: string;
  room: Room;
}

export interface Pace {
  turn: number;
  claim: number;
  /** How long the table waits for someone whose connection dropped before the computer plays for them. */
  standIn: number;
}
const PACE: Pace = { turn: 750, claim: 350, standIn: 6000 };

/** What guests send. Anything else is ignored. */
type FromGuest = { t: 'hello'; name?: unknown } | { t: 'act'; action?: unknown } | { t: 'bye' };

export class HostTable {
  state: LinkState = 'connecting';
  private link: Link;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly here = new Set<string>();

  constructor(
    url: string,
    public table: HostedTable,
    private readonly onChange: (t: HostedTable, s: LinkState) => void,
    private readonly pace: Pace = PACE,
  ) {
    // after a restart nobody is connected until the relay says so
    this.table = { ...table, room: { ...table.room, seats: table.room.seats.map((s, i) => (i > 0 && s.id !== null ? { ...s, away: true } : s)) } };
    this.link = openLink({
      url, code: table.code, role: 'host', id: table.secret,
      onState: (s) => {
        this.state = s;
        this.onChange(this.table, s);
      },
      onMessage: (m) => this.receive(m),
    });
    this.schedule();
  }

  static create(code: string, secret: string, name: string, rules: RulesConfig, level: Difficulty): HostedTable {
    return { code, secret, room: openRoom(name, rules, level) };
  }

  private set(room: Room): void {
    if (room === this.table.room) return;
    this.table = { ...this.table, room };
    for (const s of room.seats) if (s.id !== null && s.id !== HOST_ID && !s.away) this.tell(s.id);
    this.onChange(this.table, this.state);
    this.schedule();
  }

  private tell(id: string): void {
    const seat = seatOf(this.table.room, id);
    if (seat !== null) this.link.send({ to: id, data: { t: 'update', update: updateFor(this.table.room, seat) } });
  }

  private receive(m: Record<string, unknown>): void {
    const { room } = this.table;
    if (typeof m.joined === 'string') {
      this.here.add(m.joined);
      if (seatOf(room, m.joined) !== null) this.set(join(room, m.joined, '')!);
    } else if (typeof m.left === 'string') {
      this.here.delete(m.left);
      this.set(leave(room, m.left));
    } else if (typeof m.from === 'string' && m.data && typeof m.data === 'object') {
      const from = m.from, d = m.data as FromGuest;
      if (d.t === 'hello') {
        const next = join(room, from, typeof d.name === 'string' ? d.name : '');
        if (!next) this.link.send({ to: from, data: { t: 'full' } });
        else this.set(next);
      } else if (d.t === 'act' && d.action && typeof d.action === 'object') {
        const next = play(room, from, d.action as Action);
        if (next === room) this.tell(from); // a late tap: show them where the table really is
        else this.set(next);
      } else if (d.t === 'bye') this.set(this.standUp(room, from));
    }
  }

  /** Someone left for good: the computer takes the seat over, and another person may sit down there. */
  private standUp(room: Room, id: string): Room {
    const seat = seatOf(room, id);
    if (seat === null || seat === 0) return room;
    return { ...room, seats: room.seats.map((s, i) => (i === seat ? { ...s, id: null, away: false } : s)) };
  }

  private schedule(): void {
    clearTimeout(this.timer);
    const due = computerTurn(this.table.room);
    if (!due) return;
    const step = this.table.room.game!.match.hand.step;
    const wait = due.standIn ? this.pace.standIn : step === 'claims' ? this.pace.claim : this.pace.turn;
    this.timer = setTimeout(() => this.set(playComputer(this.table.room, due.seat)), wait);
  }

  start(seed: string): void {
    this.set(start(this.table.room, seed));
  }
  act(a: Action): void {
    this.set(play(this.table.room, HOST_ID, a));
  }
  next(): void {
    this.set(dealNext(this.table.room));
  }
  /** Free a seat, for instance when someone is not coming back. */
  release(id: string): void {
    this.link.send({ to: id, data: { t: 'closed' } });
    this.set(this.standUp(this.table.room, id));
  }
  wake(): void {
    this.link.wake();
  }
  /** Leave the screen: the table is kept and can be opened again. */
  pause(): void {
    clearTimeout(this.timer);
    this.link.close();
  }
  /** Close the table for everyone. */
  end(): void {
    for (const s of this.table.room.seats) if (s.id !== null && s.id !== HOST_ID) this.link.send({ to: s.id, data: { t: 'closed' } });
    this.pause();
  }
}
