'use client';

import * as React from 'react';
import { useRoomContext } from '@livekit/components-react';
import { RoomEvent } from 'livekit-client';
import { displayFont } from '../fonts';
import { playChime, preloadChimes } from './joinLeaveSounds';
import styles from '../../styles/Call.module.css';

const LOBBY_TOPIC = 'taevo-lobby';

type Pending = { id: string; name: string; createdAt: number };

/**
 * Team-member side of the waiting room: a card for each guest asking to join,
 * with a sound, Admit / Decline, and the tab title blinking if the tab is hidden.
 */
export function LobbyRequests({ roomName }: { roomName: string }) {
  const room = useRoomContext();
  const [pending, setPending] = React.useState<Pending[]>([]);
  const [busy, setBusy] = React.useState<Set<string>>(new Set());
  const seen = React.useRef<Set<string>>(new Set());

  const refresh = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/lobby/pending?roomName=${encodeURIComponent(roomName)}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { pending: Pending[] };
      const fresh = data.pending.filter((p) => !seen.current.has(p.id));
      fresh.forEach((p) => seen.current.add(p.id));
      if (fresh.length > 0) playChime('knock');
      setPending(data.pending);
    } catch {}
  }, [roomName]);

  // Instant: the server pings team members when someone knocks or is answered.
  React.useEffect(() => {
    preloadChimes();
    void refresh();
    const onData = (_payload: Uint8Array, _p: unknown, _k: unknown, topic?: string) => {
      if (topic === LOBBY_TOPIC) void refresh();
    };
    room.on(RoomEvent.DataReceived, onData);
    // safety net in case a message is missed
    const id = setInterval(() => void refresh(), 15_000);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
      clearInterval(id);
    };
  }, [room, refresh]);

  // Blink the tab title while someone is waiting and the tab is in the background.
  React.useEffect(() => {
    if (pending.length === 0) return;
    const original = document.title;
    const alert = `(${pending.length}) ${pending.length === 1 ? `${pending[0].name} quer entrar` : 'pessoas querem entrar'}`;
    let on = false;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        document.title = original;
        return;
      }
      on = !on;
      document.title = on ? alert : original;
    }, 1000);
    return () => {
      clearInterval(id);
      document.title = original;
    };
  }, [pending]);

  const decide = async (ids: string[], admit: boolean) => {
    setBusy((b) => new Set([...b, ...ids]));
    await Promise.all(
      ids.map((id) =>
        fetch('/api/lobby/pending', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomName, id, admit }),
        }).catch(() => {}),
      ),
    );
    setPending((list) => list.filter((p) => !ids.includes(p.id)));
    setBusy((b) => new Set([...b].filter((id) => !ids.includes(id))));
  };

  if (pending.length === 0) return null;
  const shown = pending.slice(0, 3);

  return (
    <section className={styles.lobby} aria-label="Pedidos para entrar" aria-live="assertive">
      {shown.map((p) => (
        <div key={p.id} className={styles.lobbyCard}>
          <span className={`${styles.lobbyAvatar} ${displayFont.className}`} aria-hidden="true">
            {p.name.trim()[0]?.toUpperCase() ?? '?'}
          </span>
          <div className={styles.lobbyText}>
            <strong>{p.name}</strong>
            <span>quer participar da chamada</span>
          </div>
          <div className={styles.lobbyActions}>
            <button
              type="button"
              className={styles.lobbyDeny}
              disabled={busy.has(p.id)}
              onClick={() => decide([p.id], false)}
            >
              Recusar
            </button>
            <button
              type="button"
              className={styles.lobbyAdmit}
              disabled={busy.has(p.id)}
              onClick={() => decide([p.id], true)}
            >
              Admitir
            </button>
          </div>
        </div>
      ))}
      {pending.length > 1 && (
        <div className={styles.lobbyMore}>
          {pending.length > 3 && <span>e mais {pending.length - 3}</span>}
          <button
            type="button"
            className={styles.lobbyAdmit}
            onClick={() =>
              decide(
                pending.map((p) => p.id),
                true,
              )
            }
          >
            Admitir todos ({pending.length})
          </button>
        </div>
      )}
    </section>
  );
}
