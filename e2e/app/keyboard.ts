// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Page } from '@playwright/test';

import type { KeyPress } from '../personas/typing';

/**
 * Personas type this many times faster than a person would. It is the same
 * for every wait, so the rhythm that the app records is the persona's own.
 */
export const SPEED = 40;

/** A key press as the page received it: what the app should have recorded. */
export type ReceivedKey = {
  key: string;
  timestamp: number;
  timeOrigin: number;
};

type RecordingWindow = Window & { __received?: ReceivedKey[] };

/**
 * Makes the page keep its own record of the key presses in the message box
 * and of the ratings that are chosen, taken before the app sees them. Has to
 * be done again after a restart.
 */
export async function recordKeys(page: Page): Promise<void> {
  await page.evaluate(() => {
    const received: ReceivedKey[] = [];
    (window as RecordingWindow).__received = received;
    const record = (key: string, { timeStamp }: Event): void => {
      const { timeOrigin } = performance;
      received.push({ key, timestamp: timeStamp, timeOrigin });
    };
    window.addEventListener(
      'keydown',
      (event) => {
        const { tagName } = event.target as Element;
        if (tagName === 'TEXTAREA') record(event.key, event);
      },
      true,
    );
    window.addEventListener(
      'click',
      (event) => {
        const { type, value } = event.target as HTMLInputElement;
        if (type === 'radio') record(value, event);
      },
      true,
    );
  });
}

/** Returns the key presses received since the last call. */
export const takeKeys = (page: Page): Promise<ReceivedKey[]> =>
  page.evaluate(() => (window as RecordingWindow).__received?.splice(0) ?? []);

/** Waits as long as the persona does, sped up. */
export const pause = (seconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, (seconds * 1000) / SPEED));

/** Types key by key. No gap is ever shorter than the persona's, sped up. */
export async function play(
  page: Page,
  keys: readonly KeyPress[],
): Promise<void> {
  for (const { key, wait, hold } of keys) {
    if (wait) await pause(wait);
    if (hold === 'down') await page.keyboard.down(key);
    else if (hold === 'up') await page.keyboard.up(key);
    else await page.keyboard.press(key);
  }
}
