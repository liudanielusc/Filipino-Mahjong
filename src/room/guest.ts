// The other devices at a shared table: they show what the host sends and send back what the player taps.

import type { Action } from '../engine/hand';
import { type Link, type LinkState, openLink } from './link';
import { ROOM_VERSION, type RoomUpdate } from './table';

export interface JoinedTable {
  code: string;
  /** This device's secret for its seat, so it gets the same seat back. */
  id: string;
  name: string;
}

export type GuestState = LinkState | 'hostAway' | 'closed' | 'otherVersion';

export class GuestTable {
  state: GuestState = 'connecting';
  update: RoomUpdate | null = null;
  private readonly link: Link;

  constructor(url: string, joined: JoinedTable, private readonly onChange: (u: RoomUpdate | null, s: GuestState) => void) {
    this.link = openLink({
      url, code: joined.code, role: 'guest', id: joined.id,
      onState: (s) => this.set(this.update, s === 'open' ? this.state : s),
      onMessage: (m) => {
        if (typeof m.host === 'boolean') {
          this.set(this.update, m.host ? 'open' : 'hostAway');
          if (m.host) this.link.send({ data: { t: 'hello', name: joined.name } });
          return;
        }
        const d = m.data as { t?: string; update?: RoomUpdate } | undefined;
        if (d?.t === 'update' && d.update) {
          if (d.update.v !== ROOM_VERSION) this.stop('otherVersion');
          else this.set(d.update, 'open');
        } else if (d?.t === 'full') this.stop('full');
        else if (d?.t === 'closed') this.stop('closed');
      },
    });
  }

  private set(u: RoomUpdate | null, s: GuestState): void {
    this.update = u;
    this.state = s;
    this.onChange(u, s);
  }
  private stop(s: GuestState): void {
    this.link.close();
    this.set(this.update, s);
  }

  act(a: Action): void {
    this.link.send({ data: { t: 'act', action: a } });
  }
  wake(): void {
    this.link.wake();
  }
  pause(): void {
    this.link.close();
  }
  /** Leave for good: the computer plays on in this seat. */
  leave(): void {
    this.link.send({ data: { t: 'bye' } });
    this.link.close();
  }
}
