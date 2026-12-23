// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { type Locator, expect } from '@playwright/test';

import {
  type StoredExchange,
  type StoredInteraction,
  sessionsInDatabase,
} from '../checks/sessions';
import type { App } from './app';
import type { Prepared } from './prepare';
import { interactionLink } from './screens';

/**
 * The participant's side of a chat, one step at a time, for tests about
 * single moments. Personas hold whole interviews in `interview.ts`.
 */

/** Where the participant writes. */
export const messageBox = ({ page }: App): Locator =>
  page.getByRole('textbox', { name: 'Message' });

/** The button beside the message that says that the Exchange is complete. */
export const doneButton = ({ page }: App): Locator =>
  page.getByRole('alert').getByRole('button', { name: 'Done' });

/**
 * Opens an Interaction from the Experiment's page and starts it. The cue of
 * the first Exchange is on the screen then, if it has one.
 */
export async function enter(
  app: App,
  { protocol, participants }: Prepared,
  { nth = 0, as = participants[0].name } = {},
): Promise<void> {
  const { name, exchanges } = protocol.interactions[nth];
  await (await interactionLink(app, as, name, 'Start')).click();
  await app.page.getByRole('button', { name: 'Start' }).click();
  const [{ cue }] = exchanges;
  if (cue) await expect(app.page.getByText(cue)).toBeVisible();
}

/** Goes back to an Interaction that has begun. */
export async function resume(
  app: App,
  { protocol, participants }: Prepared,
  { nth = 0, as = participants[0].name } = {},
): Promise<void> {
  const { name } = protocol.interactions[nth];
  await (await interactionLink(app, as, name, 'Resume')).click();
}

export type Bubble = { from: string; text: string };

/** The messages on the screen, from top to bottom. */
export const chat = ({ page }: App): Promise<Bubble[]> =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('.MuiTypography-body-xs'))
      .filter(({ textContent }) => /^(You|bot)$/.test(textContent ?? ''))
      .map((label) => ({
        from: label.textContent ?? '',
        text: (
          label.parentElement?.nextElementSibling as HTMLElement
        ).innerText.trim(),
      })),
  );

/** Sends a reply with the Enter key. After the last one, the box may be gone. */
export async function say(app: App, text: string): Promise<void> {
  const { page } = app;
  const box = messageBox(app);
  await box.fill(text);
  await page.keyboard.press('Enter');
  const withText = page.locator(':not(:placeholder-shown)');
  await expect(box.and(withText)).toBeHidden();
}

/** Sends a reply, waits for the next Question and returns it. */
export async function reply(app: App, text: string): Promise<string> {
  const { length } = await chat(app);
  await say(app, text);
  await expect.poll(async () => (await chat(app)).length).toBe(length + 2);
  const last = (await chat(app))[length + 1];
  expect(last.from).toBe('bot');
  return last.text;
}

/** Something that should not come may come late, so this waits a moment. */
export async function staysHidden(
  locator: Locator,
  forMs = 1_000,
): Promise<void> {
  const came = await locator.waitFor({ timeout: forMs }).then(
    () => true,
    () => false,
  );
  expect(came, `${locator} is there`).toBe(false);
}

/** Gives a rating. */
export async function rate({ page }: App, value: number): Promise<void> {
  await page.getByRole('radio', { name: String(value) }).click();
  await page.getByRole('button', { name: 'Submit' }).click();
}

/** What the app has stored about the Interactions of the first participant. */
export const storedInteractions = async (
  app: App,
): Promise<StoredInteraction[]> =>
  (await sessionsInDatabase(app.database))[0].interactions;

/** What the app has stored about the Exchanges of the first Interaction. */
export const storedExchanges = async (app: App): Promise<StoredExchange[]> =>
  (await storedInteractions(app))[0].exchanges;
