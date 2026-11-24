'use client';

import * as React from 'react';
import { useRoomContext } from '@livekit/components-react';
import { RoomEvent } from 'livekit-client';

/**
 * Short sounds when someone joins or leaves, like Google Meet
 * (public/sounds/entrada.mp3 and saida.mp3).
 * Only for other people, never on your own join, and rate-limited so a
 * crowd joining at once doesn't turn into noise.
 */
export const SOUNDS_PREF_KEY = 'meet:join-sounds';

export function readSoundsPref() {
  try {
    return localStorage.getItem(SOUNDS_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

export function writeSoundsPref(on: boolean) {
  try {
    localStorage.setItem(SOUNDS_PREF_KEY, on ? '1' : '0');
  } catch {}
}

const SOUND_FILES = {
  join: '/sounds/entrada.mp3',
  leave: '/sounds/saida.mp3',
  // someone asking to join from the waiting room
  knock: '/sounds/pedido.mp3',
} as const;

const cache = new Map<string, HTMLAudioElement>();

/** Loads the sounds ahead of time, so the first chime plays without delay. */
export function preloadChimes() {
  if (typeof window === 'undefined') return;
  for (const src of new Set(Object.values(SOUND_FILES))) {
    if (cache.has(src)) continue;
    const audio = new Audio(src);
    audio.preload = 'auto';
    audio.load();
    cache.set(src, audio);
  }
}

export function playChime(kind: keyof typeof SOUND_FILES) {
  try {
    const src = SOUND_FILES[kind];
    const base = cache.get(src) ?? new Audio(src);
    cache.set(src, base);
    // a fresh copy so two chimes in a row can overlap instead of cutting each other
    const audio = base.cloneNode(true) as HTMLAudioElement;
    audio.volume = 0.7;
    void audio.play().catch(() => {});
  } catch {
    // audio not available — ignore
  }
}

export function useJoinLeaveSounds(enabled: boolean) {
  const room = useRoomContext();
  React.useEffect(() => {
    if (!enabled) return;
    preloadChimes();
    let last = 0;
    const play = (kind: 'join' | 'leave') => {
      const now = Date.now();
      if (now - last < 1200) return; // several people at once → one chime
      last = now;
      playChime(kind);
    };
    const onJoin = () => play('join');
    const onLeave = () => play('leave');
    room.on(RoomEvent.ParticipantConnected, onJoin);
    room.on(RoomEvent.ParticipantDisconnected, onLeave);
    return () => {
      room.off(RoomEvent.ParticipantConnected, onJoin);
      room.off(RoomEvent.ParticipantDisconnected, onLeave);
    };
  }, [room, enabled]);
}
