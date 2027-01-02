// Playing with other people, each on their own phone: open or join a table, wait in the lobby, play.
// The rules of who sits where live in src/room; this file only shows them.

import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { Difficulty } from '../../ai';
import type { CustomPreset } from '../../persistence/presets';
import type { Settings } from '../../persistence/settings';
import { type GuestState, GuestTable, type JoinedTable } from '../../room/guest';
import { HostTable, type HostedTable } from '../../room/host';
import { type LinkState, isCode, newCode, newSecret, readCode } from '../../room/link';
import type { SavedRoom } from '../../room/saved';
import { HOST_ID, MAX_NAME, type RoomUpdate, cleanName, updateFor } from '../../room/table';
import { PRESETS } from '../../rules/presets';
import { RulesOverlay } from '../RulesOverlay';
import { SeatNames } from '../names';
import { ResultModal } from '../result/ResultModal';
import { type Playable, Table } from '../table/Table';

interface Props {
  url: string;
  saved: SavedRoom | null;
  /** From an invitation link. */
  invited?: string | undefined;
  customPresets: CustomPreset[];
  settings: Settings;
  onSettings: (s: Settings) => void;
  onSave: (r: SavedRoom | null) => void;
  onBack: () => void;
  seed: () => string;
}

export function TogetherScreen(p: Props) {
  const [room, setRoom] = useState<SavedRoom | null>(p.saved);
  const go = (r: SavedRoom | null) => {
    p.onSave(r);
    setRoom(r);
  };
  if (room?.role === 'host') return <Hosting key={room.code} {...p} table={room} onLeave={() => go(null)} />;
  if (room?.role === 'guest') return <Joining key={room.code} {...p} table={room} onLeave={() => go(null)} />;
  return <Door {...p} onOpen={go} />;
}

function Page({ title, onBack, backLabel = 'Back', note, children }: { title: string; onBack: () => void; backLabel?: string; note?: string; children: ReactNode }) {
  return (
    <div className="screen scorer">
      <header className="screen__header">
        <button className="btn btn--ghost btn--small" onClick={onBack}>{backLabel}</button>
        <h1>{title}</h1>
        {note && <span className="coach__note">{note}</span>}
      </header>
      {children}
    </div>
  );
}

function Door({ invited, customPresets, onOpen, onBack }: Props & { onOpen: (r: SavedRoom) => void }) {
  const all = [...PRESETS, ...customPresets.map((c) => c.rules)];
  const [name, setName] = useState('');
  const [code, setCode] = useState(invited ?? '');
  const [rulesId, setRulesId] = useState(all[0]!.id);
  const [level, setLevel] = useState<Difficulty>('medium');
  const who = cleanName(name);
  return (
    <Page title="Play together" onBack={onBack}>
      <p className="stats__small">Everyone plays on their own phone. One person opens the table and shares its code. The computer fills any empty seat.</p>
      <label className="row save-as together__name"><span>Your name</span><input type="text" maxLength={MAX_NAME} autoComplete="off" placeholder="What the others see" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="stats__cols">
        <section className="panel">
          <h2>Join a table</h2>
          <label className="row save-as"><span>Table code</span><input type="text" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABC234" value={code} onChange={(e) => setCode(readCode(e.target.value))} /></label>
          <div className="coach__actions"><button className={`btn${invited ? ' btn--primary' : ''}`} disabled={!who || !isCode(code)} onClick={() => onOpen({ role: 'guest', code, id: newSecret(), name: who })}>Join</button></div>
        </section>
        <section className="panel">
          <h2>Open a table</h2>
          <label className="row"><span>Rules</span><select value={rulesId} onChange={(e) => setRulesId(e.target.value)}>{all.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label className="row"><span>Computer players</span><select value={level} onChange={(e) => setLevel(e.target.value as Difficulty)}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
          <div className="coach__actions"><button className={`btn${invited ? '' : ' btn--primary'}`} disabled={!who} onClick={() => onOpen({ role: 'host', ...HostTable.create(newCode(), newSecret(), who, all.find((r) => r.id === rulesId)!, level) })}>Open a table</button></div>
        </section>
      </div>
      {!who && <p className="stats__small">Enter your name first.</p>}
    </Page>
  );
}

const inviteLink = (code: string): string | null => (/^https?:$/.test(location.protocol) ? `${location.origin}${location.pathname}?table=${code}` : null);

function Seats({ u, action }: { u: RoomUpdate; action?: (i: number) => ReactNode }) {
  return (
    <ul className="together__seats">
      {u.people.map((s, i) => (
        <li key={i} className={s.person ? 'together__seat--person' : ''}>
          <strong>{s.name}</strong>
          <span className="stats__small">{i === 0 ? 'You' : !s.person ? 'Computer' : s.away ? 'Away' : 'Here'}</span>
          {action?.(i)}
        </li>
      ))}
    </ul>
  );
}

/** Phones drop connections when the app is in the background, so try again as soon as it is back in front. */
function useWake(wake: () => void) {
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && wake();
    document.addEventListener('visibilitychange', on);
    window.addEventListener('online', on);
    return () => {
      document.removeEventListener('visibilitychange', on);
      window.removeEventListener('online', on);
    };
  });
}

/** The table itself, the same for host and guests: it is drawn from an update, never from the real game. */
function Play({ u, act, error, settings, onSettings, onMenu, onNext, onOver, overLabel }: { u: RoomUpdate; act: Playable['act']; error: string | null; settings: Settings; onSettings: (s: Settings) => void; onMenu: () => void; onNext: (() => void) | string; onOver: () => void; overLabel: string }) {
  const [rules, setRules] = useState<null | 'rules' | 'jokers'>(null);
  const match = u.match!;
  return (
    <SeatNames.Provider value={u.names}>
      <Table
        shared
        game={{ match, legal: u.legal, thinking: u.waiting, act, error }}
        levels={u.people.map((s) => (!s.person ? 'Computer' : s.away ? 'Away' : 'Player'))}
        sound={settings.sound}
        onToggleSound={() => onSettings({ ...settings, sound: !settings.sound })}
        onMenu={(w) => (w === 'rules' || w === 'jokers' ? setRules(w) : onMenu())}
      />
      <ResultModal match={match} onNext={onNext} onNewGame={onOver} newGameLabel={overLabel} />
      {rules && <RulesOverlay rules={match.rules} onClose={() => setRules(null)} {...(rules === 'jokers' ? { focus: 'jokers' as const } : {})} />}
    </SeatNames.Provider>
  );
}

const HOST_TROUBLE: Partial<Record<LinkState, string>> = {
  lost: 'The connection dropped. Trying again…',
  refused: 'This code belongs to another table. Close this one and open a new one.',
  replaced: 'This table is open in another window.',
};

function Hosting({ url, table: first, settings, onSettings, onSave, onBack, onLeave, seed }: Props & { table: HostedTable; onLeave: () => void }) {
  const [table, setTable] = useState(first);
  const [state, setState] = useState<LinkState>('connecting');
  const [inLobby, setInLobby] = useState(!first.room.game);
  const host = useRef<HostTable | null>(null);
  const save = useRef(onSave);
  useEffect(() => {
    save.current = onSave;
  });
  useEffect(() => {
    const h = new HostTable(url, first, (t, s) => {
      setTable(t);
      setState(s);
      save.current({ role: 'host', ...t });
    });
    host.current = h;
    return () => h.pause();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- one connection per table
  useWake(() => host.current?.wake());

  const { room, code } = table;
  const u = updateFor(room, 0);
  const trouble = HOST_TROUBLE[state] ?? null;
  const end = () => {
    if (room.game && room.game.match.phase !== 'matchOver' && !window.confirm('Close the table for everyone?')) return;
    host.current?.end();
    onLeave();
  };
  if (u.match && !inLobby) {
    return <Play u={u} error={trouble} act={(a) => host.current?.act(a)} settings={settings} onSettings={onSettings} onMenu={() => setInLobby(true)} onNext={() => host.current?.next()} onOver={end} overLabel="Close the table" />;
  }
  const link = inviteLink(code);
  const people = room.seats.filter((s) => s.id !== null).length;
  return (
    <Page title="Your table" onBack={onBack} note={room.rules.name}>
      <div className="stats__cols">
        <section className="panel together__code">
          <h2>Table code</h2>
          <output aria-label="Table code">{code}</output>
          {link && <p className="stats__small together__link">{link}</p>}
          <Share code={code} link={link} />
          <p className="stats__small" role="status">{trouble ?? (state === 'open' ? 'Open. Others can join now.' : 'Opening the table…')}</p>
        </section>
        <section className="panel">
          <h2>At the table</h2>
          <Seats u={u} action={(i) => {
            const s = room.seats[i]!;
            return s.id !== null && s.id !== HOST_ID ? <button className="btn btn--ghost btn--small" onClick={() => host.current?.release(s.id!)}>{s.away ? 'Give up the seat' : 'Remove'}</button> : null;
          }} />
          <div className="coach__actions">
            <button className="btn btn--primary" onClick={() => { if (!room.game) host.current?.start(seed()); setInLobby(false); }}>{room.game ? 'Back to the game' : people > 1 ? 'Deal' : 'Deal and let others join later'}</button>
            <button className="btn btn--ghost" onClick={end}>Close the table</button>
          </div>
        </section>
      </div>
    </Page>
  );
}

function Share({ code, link }: { code: string; link: string | null }) {
  const [done, setDone] = useState(false);
  const text = link ? `Mahjong? Join my table: ${link}` : `Mahjong? My table code is ${code}`;
  // plain http on a home network has neither, whatever the types say
  const nav = navigator as { share?: (d: { text: string }) => Promise<void>; clipboard?: Clipboard };
  const share = async () => {
    try {
      if (nav.share) await nav.share({ text });
      else await nav.clipboard?.writeText(text);
      setDone(true);
    } catch {
      /* cancelled, or not allowed here: the code is on the screen */
    }
  };
  if (!nav.share && !nav.clipboard) return null;
  return <button className="btn btn--small" onClick={() => void share()}>{done ? 'Invitation ready' : 'Invite'}</button>;
}

const GUEST_TROUBLE: Partial<Record<GuestState, string>> = {
  lost: 'The connection dropped. Trying again…',
  hostAway: 'The person who opened the table is away. The game goes on when they are back.',
};
const GUEST_OVER: Partial<Record<GuestState, string>> = {
  noTable: 'There is no table with this code. Check it with the person who opened the table.',
  full: 'Four people already sit at this table.',
  closed: 'This table has been closed.',
  replaced: 'You opened this table in another window.',
  otherVersion: 'The table runs another version of the app. Update the app on both phones.',
};

function Joining({ url, table, settings, onSettings, onBack, onLeave }: Props & { table: JoinedTable; onLeave: () => void }) {
  const [u, setU] = useState<RoomUpdate | null>(null);
  const [state, setState] = useState<GuestState>('connecting');
  const [inLobby, setInLobby] = useState(false);
  const guest = useRef<GuestTable | null>(null);
  useEffect(() => {
    const g = new GuestTable(url, table, (next, s) => {
      setU(next);
      setState(s);
    });
    guest.current = g;
    return () => g.pause();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- one connection per table
  useWake(() => guest.current?.wake());

  const over = GUEST_OVER[state];
  const leave = () => {
    guest.current?.leave();
    onLeave();
  };
  if (u?.match && !inLobby && !over) {
    return <Play u={u} error={GUEST_TROUBLE[state] ?? null} act={(a) => guest.current?.act(a)} settings={settings} onSettings={onSettings} onMenu={() => setInLobby(true)} onNext="The next hand is dealt from the phone that opened the table." onOver={leave} overLabel="Leave the table" />;
  }
  return (
    <Page title={`Table ${table.code}`} onBack={over ? onLeave : onBack} {...(u ? { note: u.rulesName } : {})}>
      <section className="panel">
        <p role="status">{over ?? GUEST_TROUBLE[state] ?? (!u ? 'Joining…' : u.match ? 'The game is on.' : 'You have a seat. Waiting for the deal…')}</p>
        {u && !over && <Seats u={u} />}
        <div className="coach__actions">
          {u?.match && !over && <button className="btn btn--primary" onClick={() => setInLobby(false)}>Back to the game</button>}
          <button className="btn btn--ghost" onClick={leave}>{over ? 'OK' : 'Leave the table'}</button>
        </div>
      </section>
    </Page>
  );
}

