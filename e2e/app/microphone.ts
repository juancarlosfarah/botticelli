// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Page } from '@playwright/test';

/** What Chromium has, and TypeScript does not know yet. */
type Chromium = {
  /** A track that plays what is written into it. */
  MediaStreamTrackGenerator: new (options: {
    kind: 'audio';
  }) => MediaStreamTrack & { writable: WritableStream };
  AudioData: new (sound: Record<string, unknown>) => unknown;
};

/** Runs in the page. */
function hum(): void {
  const { clearInterval, setInterval } = window;
  const { AudioData, MediaStreamTrackGenerator } =
    window as unknown as Chromium;
  const { mediaDevices } = navigator;
  const { getUserMedia } = MediaDevices.prototype;
  const RATE = 48_000;
  const FRAMES = RATE / 100;

  mediaDevices.getUserMedia = async (constraints): Promise<MediaStream> => {
    if (constraints?.video) return getUserMedia.call(mediaDevices, constraints);
    const { state } = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    if (state === 'denied') {
      throw new DOMException('Permission denied', 'NotAllowedError');
    }
    const track = new MediaStreamTrackGenerator({ kind: 'audio' });
    const writer = track.writable.getWriter();
    let at = 0;
    const timer = setInterval(() => {
      if (track.readyState === 'ended') {
        clearInterval(timer);
        return;
      }
      void writer.write(
        new AudioData({
          format: 'f32',
          sampleRate: RATE,
          numberOfFrames: FRAMES,
          numberOfChannels: 1,
          timestamp: (at * 1_000_000) / RATE,
          data: Float32Array.from(
            { length: FRAMES },
            (_, n) => Math.sin(((at + n) / RATE) * 440 * 2 * Math.PI) / 10,
          ),
        }),
      );
      at += FRAMES;
    }, 10);
    return new MediaStream([track]);
  };

  // it would ask the system, too; voice input opens one for each recording,
  // and connects it with nothing that is used
  const node = { connect: (): void => undefined };
  Object.assign(window, {
    AudioContext: class {
      createMediaStreamSource = (): unknown => node;
      createMediaStreamDestination = (): unknown => node;
    },
  });
}

/**
 * Gives a page a microphone that hums, in place of the computer's.
 *
 * Chromium has a fake one, but on a Mac each page that asks for it leaves
 * connections open in the audio service of the system, which never closes
 * them. After a few hundred tests that service takes gigabytes of memory and
 * a processor core for itself, until it is restarted. This microphone is made
 * in the page, and the system does not know of it.
 */
export async function giveMicrophone(page: Page): Promise<void> {
  await page.addInitScript(hum);
  // the first page is there already
  await page.evaluate(hum);
}
