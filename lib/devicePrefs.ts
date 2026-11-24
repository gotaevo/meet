'use client';

/**
 * Remembers the devices chosen during a call, so the next call starts with them.
 * Microphone and camera go in LiveKit's own "lk-user-choices" (read by the join
 * screen); the speaker / headphones choice goes in "meet:audio-output".
 */
const CHOICES_KEY = 'lk-user-choices';
const OUTPUT_KEY = 'meet:audio-output';

export function saveDevice(kind: MediaDeviceKind, deviceId: string) {
  try {
    if (kind === 'audiooutput') {
      localStorage.setItem(OUTPUT_KEY, deviceId);
      return;
    }
    const choices = JSON.parse(localStorage.getItem(CHOICES_KEY) ?? '{}');
    if (kind === 'audioinput') choices.audioDeviceId = deviceId;
    if (kind === 'videoinput') choices.videoDeviceId = deviceId;
    localStorage.setItem(CHOICES_KEY, JSON.stringify(choices));
  } catch {}
}

export function savedAudioOutput() {
  try {
    return localStorage.getItem(OUTPUT_KEY) || undefined;
  } catch {
    return undefined;
  }
}
