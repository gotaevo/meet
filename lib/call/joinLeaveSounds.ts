'use client';

import * as React from 'react';
import { useRoomContext } from '@livekit/components-react';
import { ConnectionState, RoomEvent } from 'livekit-client';
import { saveDevice, savedAudioOutput } from '../devicePrefs';

/**
 * Short sounds when someone joins or leaves, like Google Meet
 * (public/sounds/entrada.mp3 and saida.mp3).
 * Rate-limited so a crowd joining at once doesn't turn into noise.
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
  // someone asking to join from the waiting room (heard by everyone in the call)
  knock: '/sounds/pedido.mp3',
  // the guest who is waiting to be let in
  waiting: '/sounds/esperando.mp3',
} as const;

let outputDeviceId: string | undefined;

/** Sounds play on the speaker/headphones chosen in the call, not the system default. */
export function setChimeOutput(deviceId: string | undefined) {
  outputDeviceId = deviceId && deviceId !== 'default' ? deviceId : undefined;
}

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
    const audio = base.cloneNode(true) as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    audio.volume = 0.7;
    const sink = outputDeviceId && audio.setSinkId ? audio.setSinkId(outputDeviceId).catch(() => {}) : Promise.resolve();
    void sink.then(() => audio.play()).catch(() => {});
  } catch {
    // audio not available — ignore
  }
}

const LOBBY_TOPIC = 'taevo-lobby';

/**
 * Plays: someone else joins / leaves; you join (as soon as you're in) and leave;
 * and, for guests, someone knocking (team members hear it from LobbyRequests).
 * Also keeps the sounds on the call's speaker/headphones.
 */
export function useJoinLeaveSounds(enabled: boolean) {
  const room = useRoomContext();

  // follow the speaker/headphones selected in the call, and remember every
  // device change for the next call
  React.useEffect(() => {
    const saved = savedAudioOutput();
    setChimeOutput(room.getActiveDevice('audiooutput') ?? saved);
    const onDevice = (kind: MediaDeviceKind, id: string) => {
      if (kind === 'audiooutput') setChimeOutput(id);
      if (id) saveDevice(kind, id);
    };
    room.on(RoomEvent.ActiveDeviceChanged, onDevice);
    return () => {
      room.off(RoomEvent.ActiveDeviceChanged, onDevice);
    };
  }, [room]);

  React.useEffect(() => {
    if (!enabled) return;
    preloadChimes();
    let last = 0;
    const play = (kind: 'join' | 'leave' | 'knock') => {
      const now = Date.now();
      if (kind !== 'knock' && now - last < 1200) return; // several people at once → one chime
      if (kind !== 'knock') last = now;
      playChime(kind);
    };
    const onJoin = () => play('join');
    const onLeave = () => play('leave');
    const onSelfJoin = () => play('join');
    const onSelfLeave = () => playChime('leave');
    const onData = (payload: Uint8Array, _p: unknown, _k: unknown, topic?: string) => {
      if (topic !== LOBBY_TOPIC) return;
      try {
        if (JSON.parse(new TextDecoder().decode(payload)).type === 'knock-sound') play('knock');
      } catch {}
    };
    if (room.state === ConnectionState.Connected) onSelfJoin();
    room.on(RoomEvent.Connected, onSelfJoin);
    room.on(RoomEvent.Disconnected, onSelfLeave);
    room.on(RoomEvent.ParticipantConnected, onJoin);
    room.on(RoomEvent.ParticipantDisconnected, onLeave);
    room.on(RoomEvent.DataReceived, onData);
    return () => {
      room.off(RoomEvent.Connected, onSelfJoin);
      room.off(RoomEvent.Disconnected, onSelfLeave);
      room.off(RoomEvent.ParticipantConnected, onJoin);
      room.off(RoomEvent.ParticipantDisconnected, onLeave);
      room.off(RoomEvent.DataReceived, onData);
    };
  }, [room, enabled]);
}
