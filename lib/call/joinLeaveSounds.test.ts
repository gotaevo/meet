import { describe, expect, it } from 'vitest';
import { Track } from 'livekit-client';
import { muteChimeFor } from './joinLeaveSounds';

describe('muteChimeFor', () => {
  it('plays the camera sound when someone else turns off their camera', () => {
    expect(muteChimeFor(Track.Source.Camera, false)).toBe('cameraOff');
  });

  it('plays the microphone sound when someone else turns off their microphone', () => {
    expect(muteChimeFor(Track.Source.Microphone, false)).toBe('micOff');
  });

  it('stays silent for the person who turned it off', () => {
    expect(muteChimeFor(Track.Source.Camera, true)).toBeNull();
    expect(muteChimeFor(Track.Source.Microphone, true)).toBeNull();
  });

  it('ignores other kinds of tracks', () => {
    expect(muteChimeFor(Track.Source.ScreenShare, false)).toBeNull();
    expect(muteChimeFor(Track.Source.ScreenShareAudio, false)).toBeNull();
    expect(muteChimeFor(Track.Source.Unknown, false)).toBeNull();
  });
});
