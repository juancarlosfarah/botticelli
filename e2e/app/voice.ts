// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { type Locator, expect } from '@playwright/test';

import type { App } from './app';

/** How a participant replies by voice. */

/** Starts and ends a recording. */
export const recordButton = ({ page }: App): Locator =>
  page.getByRole('button', { name: 'recording' });
export const sendButton = ({ page }: App): Locator =>
  page.getByRole('button', { name: 'send' });
/** The recordings that wait to be sent, each with a button to delete it. */
export const unsent = ({ page }: App): Locator =>
  page.locator('ul').last().locator('audio');
/** The players in the chat. */
export const sent = ({ page }: App): Locator =>
  page.locator('audio:has(source[type="audio/wav"])');

/** Records for a second. */
export async function record(app: App): Promise<void> {
  const before = await unsent(app).count();
  await recordButton(app).click();
  await expect(app.page.getByText('Recording: 1s')).toBeVisible();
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
