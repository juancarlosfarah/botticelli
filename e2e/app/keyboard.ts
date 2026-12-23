// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { CDPSession, Page } from '@playwright/test';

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
      // the largest of a few, in case the computer interrupts the two readings
      const timeOrigin = Math.max(
        ...[1, 2, 3].map(() => Date.now() - performance.now()),
      );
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

/** Talks to the browser itself, for what Playwright's keyboard cannot do. */
async function withBrowser<Result>(
  page: Page,
  act: (session: CDPSession) => Promise<Result>,
): Promise<Result> {
  const session = await page.context().newCDPSession(page);
  try {
    return await act(session);
  } finally {
    await session.detach();
  }
}

/** A key of another keyboard than the US one that Playwright has. */
const pressForeign = (page: Page, key: string): Promise<void> =>
  withBrowser(page, async (session) => {
    const press = { key, text: key, unmodifiedText: key };
    await session.send('Input.dispatchKeyEvent', { type: 'keyDown', ...press });
    await session.send('Input.dispatchKeyEvent', { type: 'keyUp', key });
  });

const isForeign = (key: string): boolean => (key.codePointAt(0) ?? 0) > 0x7e;

/** Types key by key. No gap is ever shorter than the persona's, sped up. */
export async function play(
  page: Page,
  keys: readonly KeyPress[],
): Promise<void> {
  for (const { key, wait, hold } of keys) {
    if (wait) await pause(wait);
    if (hold === 'down') await page.keyboard.down(key);
    else if (hold === 'up') await page.keyboard.up(key);
    else if (isForeign(key)) await pressForeign(page, key);
    else await page.keyboard.press(key);
  }
}

/** The key that is held for shortcuts such as pasting. */
const SHORTCUT = process.platform === 'darwin' ? 'Meta' : 'Control';

/**
 * Pastes text, and returns the keys that this takes. The system's clipboard
 * is left alone, as it belongs to whoever uses this computer: the page gets
 * the key press and the text as from a real one.
 */
export async function paste(
  page: Page,
  text: string,
  by: 'keys' | 'mouse',
): Promise<KeyPress[]> {
  if (by === 'mouse') {
    await page.keyboard.insertText(text);
    return [];
  }
  await page.keyboard.down(SHORTCUT);
  await page.evaluate((shortcut) => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'v',
        metaKey: shortcut === 'Meta',
        ctrlKey: shortcut === 'Control',
        bubbles: true,
        cancelable: true,
      }),
    );
  }, SHORTCUT);
  await page.keyboard.insertText(text);
  await page.keyboard.up(SHORTCUT);
  return [
    { key: SHORTCUT, wait: 0, hold: 'down' },
    { key: 'v', wait: 0 },
    { key: SHORTCUT, wait: 0, hold: 'up' },
  ];
}

/**
 * Writes with an input method: each step replaces the one before, and `text`
 * the last one. The page hears of a key that confirms the last step, but the
 * input method takes it: it writes nothing itself.
 */
export const compose = (
  page: Page,
  steps: readonly string[],
  text: string,
  key?: 'Enter',
): Promise<void> =>
  withBrowser(page, async (session) => {
    for (const step of steps) {
      const { length } = step;
      await session.send('Input.imeSetComposition', {
        text: step,
        selectionStart: length,
        selectionEnd: length,
      });
    }
    // every key that an input method takes has the code 229
    const press = { key, code: key, windowsVirtualKeyCode: 229 };
    if (key) {
      const type = 'rawKeyDown';
      await session.send('Input.dispatchKeyEvent', { type, ...press });
    }
    await session.send('Input.insertText', { text });
    if (key) {
      await session.send('Input.dispatchKeyEvent', { type: 'keyUp', ...press });
    }
  });
