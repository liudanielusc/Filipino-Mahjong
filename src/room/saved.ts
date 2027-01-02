// The one shared table this device is part of, kept so that closing the app does not end the game.

import { checkMatchIntegrity } from '../persistence/integrity';
import { type KeyValueStore, STORAGE_KEYS } from '../persistence/storage';
import type { JoinedTable } from './guest';
import type { HostedTable } from './host';
import { isCode } from './link';
import { HOST_ID, ROOM_VERSION } from './table';

export type SavedRoom = ({ role: 'host' } & HostedTable) | ({ role: 'guest' } & JoinedTable);

export function saveRoom(store: KeyValueStore, r: SavedRoom | null): void {
  if (r) store.set(STORAGE_KEYS.room, JSON.stringify(r));
  else store.remove(STORAGE_KEYS.room);
}

export function loadRoom(store: KeyValueStore): SavedRoom | null {
  const json = store.get(STORAGE_KEYS.room);
  if (!json) return null;
  try {
    const r = JSON.parse(json) as SavedRoom;
    if (!isCode(r.code)) throw new Error('code');
    if (r.role === 'guest' && typeof r.id === 'string' && typeof r.name === 'string') return r;
    if (r.role !== 'host' || typeof r.secret !== 'string' || r.room.v !== ROOM_VERSION || r.room.seats.length !== 4 || r.room.seats[0]!.id !== HOST_ID) throw new Error('room');
    if (r.room.game) checkMatchIntegrity(r.room.game.match);
    return r;
  } catch {
    store.remove(STORAGE_KEYS.room);
    return null;
  }
}
