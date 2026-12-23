// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { type Locator, expect } from '@playwright/test';

import type { App } from './app';

/** How a participant replies by voice. */

/** Starts and ends a recording. */
export const recordButton = ({ page }: App): Locator =>
  page.getByRole('button', { name: 'recording' });
/** For how long the app has been recording: there after the first second. */
export const recordingTime = ({ page }: App): Locator =>
  page.getByText(/^Recording: [1-9]\d*s$/);
export const sendButton = ({ page }: App): Locator =>
  page.getByRole('button', { name: 'send' });
/** The recordings that wait to be sent, each with a button to delete it. */
export const unsent = ({ page }: App): Locator =>
  page.locator('ul').last().locator('audio');
/** The players in the chat. */
export const sent = ({ page }: App): Locator =>
  page.locator('audio:not(ul audio)');

/** Records for a second. */
export async function record(app: App): Promise<void> {
  const before = await unsent(app).count();
  await recordButton(app).click();
  await expect(recordingTime(app)).toBeVisible();
  await recordButton(app).click();
  await expect(unsent(app)).toHaveCount(before + 1);
}

/**
 * Sends what was recorded, as if the programs had understood these texts, and
 * waits for the answer.
 */
export async function send(app: App, ...transcripts: string[]): Promise<void> {
  const { length } = app.model.chats;
  app.transcripts(...transcripts);
  await sendButton(app).click();
  await expect.poll(() => app.model.chats.length).toBe(length + 1);
  await expect(unsent(app)).toHaveCount(0);
  await app.settle();
}

type Watched = {
  tracks: MediaStreamTrack[];
  /** Lets the app have the microphone, if it has to wait for it. */
  allow: () => void;
};

/**
 * Watches the microphone. It is 'live' while the app uses it, and 'ended' after
 * that; there is an entry for each time that the app has asked for it.
 */
export async function watchMicrophone(
  { page }: App,
  { hasToWait = false } = {},
): Promise<{
  states: () => Promise<string[]>;
  allow: () => Promise<void>;
  unplug: () => Promise<void>;
}> {
  await page.evaluate((waits) => {
    const { mediaDevices } = navigator;
    const getUserMedia = mediaDevices.getUserMedia.bind(mediaDevices);
    const tracks: MediaStreamTrack[] = [];
    let allow = (): void => undefined;
    const allowed = new Promise<void>((resolve) => {
      allow = resolve;
    });
    Object.assign(window, { watched: { tracks, allow } });
    mediaDevices.getUserMedia = async (constraints): Promise<MediaStream> => {
      const stream = await getUserMedia(constraints);
      tracks.push(...stream.getTracks());
      if (waits) await allowed;
      return stream;
    };
  }, hasToWait);
  const watched = <T>(act: (microphone: Watched) => T): Promise<T> =>
    page
      .evaluateHandle(() => (window as unknown as { watched: Watched }).watched)
      .then((handle) => handle.evaluate(act));
  return {
    states: () =>
      watched(({ tracks }) => tracks.map(({ readyState }) => readyState)),
    allow: () => watched(({ allow }) => allow()),
    unplug: () =>
      watched(({ tracks }) => tracks.forEach((track) => track.stop())),
  };
}
