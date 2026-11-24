'use client';

import * as React from 'react';
import { displayFont } from './fonts';
import { playChime, setChimeOutput } from './call/joinLeaveSounds';
import { savedAudioOutput } from './devicePrefs';
import styles from '../styles/Home.module.css';

/**
 * Guest side of the waiting room: "Pedindo para entrar…" while someone from the
 * team decides. Checks for the answer every 2 seconds.
 */

const admissionKey = (room: string) => `taevo:admission:${room}`;

/** A saved admission for this room that hasn't expired yet. */
export function loadAdmission(room: string) {
  try {
    const token = localStorage.getItem(admissionKey(room));
    if (!token) return null;
    const payload = JSON.parse(atob(token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp * 1000 > Date.now() + 60_000 ? token : null;
  } catch {
    return null;
  }
}
export function saveAdmission(room: string, token: string) {
  try {
    localStorage.setItem(admissionKey(room), token);
  } catch {}
}
export function clearAdmission(room: string) {
  try {
    localStorage.removeItem(admissionKey(room));
  } catch {}
}

type Status = 'pending' | 'denied' | 'expired';

export function WaitingRoom({
  roomName,
  requestId,
  name,
  onAdmitted,
  onRetry,
  onLeave,
}: {
  roomName: string;
  requestId: string;
  name: string;
  onAdmitted: (admission: string) => void;
  onRetry: () => Promise<boolean>;
  onLeave: () => void;
}) {
  const [status, setStatus] = React.useState<Status>('pending');

  // "Esperando…" sound once when the request is sent, on the speaker chosen last time
  React.useEffect(() => {
    setChimeOutput(savedAudioOutput());
    playChime('waiting');
  }, [requestId]);

  React.useEffect(() => {
    setStatus('pending');
    let stopped = false;
    const check = async () => {
      try {
        const res = await fetch(
          `/api/lobby?roomName=${encodeURIComponent(roomName)}&id=${encodeURIComponent(requestId)}`,
          { cache: 'no-store' },
        );
        const data = await res.json();
        if (stopped) return;
        if (data.status === 'admitted' && data.admission) {
          stopped = true;
          onAdmitted(data.admission);
        } else if (data.status === 'denied' || data.status === 'expired') {
          stopped = true;
          setStatus(data.status);
        }
      } catch {
        // offline for a moment — try again on the next tick
      }
    };
    const id = setInterval(() => !stopped && check(), 2000);
    void check();
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [roomName, requestId, onAdmitted]);

  const cancel = () => {
    void fetch(`/api/lobby?roomName=${encodeURIComponent(roomName)}&id=${encodeURIComponent(requestId)}`, {
      method: 'DELETE',
    });
    onLeave();
  };

  // If the guest closes the tab while waiting, withdraw the request.
  React.useEffect(() => {
    if (status !== 'pending') return;
    const bye = () =>
      navigator.sendBeacon?.(
        `/api/lobby/leave?roomName=${encodeURIComponent(roomName)}&id=${encodeURIComponent(requestId)}`,
      );
    window.addEventListener('pagehide', bye);
    return () => window.removeEventListener('pagehide', bye);
  }, [status, roomName, requestId]);

  return (
    <main className={styles.page} style={{ height: '100%' }} data-lk-theme="default">
      <section className={styles.panel}>
        <img className={styles.logo} src="/images/logo.svg" alt="Taevo Meet" width="148" height="40" />
        <div className={styles.content} aria-live="polite">
          {status === 'pending' && (
            <>
              <span className={styles.waitingDots} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <h1 className={`${styles.title} ${displayFont.className}`}>
                Pedindo para
                <br />
                entrar…
              </h1>
              <p className={styles.lead}>
                Olá, {name}! Alguém da equipe vai deixar você entrar em instantes. Mantenha esta página
                aberta.
              </p>
              <div className={styles.actions}>
                <button type="button" className={styles.secondary} onClick={cancel}>
                  Cancelar
                </button>
              </div>
            </>
          )}
          {status === 'denied' && (
            <>
              <h1 className={`${styles.title} ${displayFont.className}`}>
                Seu pedido
                <br />
                foi recusado.
              </h1>
              <p className={styles.lead}>
                Alguém na chamada recusou a sua entrada. Se achar que foi engano, fale com quem te
                enviou o convite.
              </p>
            </>
          )}
          {status === 'expired' && (
            <>
              <h1 className={`${styles.title} ${displayFont.className}`}>
                Ninguém
                <br />
                respondeu.
              </h1>
              <p className={styles.lead}>
                Seu pedido expirou depois de 10 minutos sem resposta. Você pode pedir de novo.
              </p>
              <div className={styles.actions}>
                <button type="button" className={styles.primary} onClick={() => void onRetry()}>
                  Pedir para entrar de novo
                </button>
              </div>
            </>
          )}
        </div>
        <span />
      </section>
      <section className={styles.mosaic} aria-hidden="true">
        <div className={`${styles.tile} ${styles.t1}`} />
        <div className={`${styles.tile} ${styles.t2}`} />
        <div className={`${styles.tile} ${styles.t3}`} />
        <div className={`${styles.tile} ${styles.t4}`} />
      </section>
    </main>
  );
}
