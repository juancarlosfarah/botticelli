// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { expect } from '@playwright/test';

import type { ProtocolExchange, ProtocolInteraction } from '../checks/protocol';
import { firedWith, isJudging } from '../checks/triggers';
import type { ModelCall } from '../model/simulatedModel';
import { type Persona, randomFor } from '../personas/personas';
import type { Random } from '../personas/random';
import { type KeyPress, typed } from '../personas/typing';
import type { App } from './app';
import {
  type ReceivedKey,
  pause,
  play,
  recordKeys,
  takeKeys,
} from './keyboard';
import { interactionLink } from './screens';

/** A participant of the Experiment, as the researcher created them. */
export type Participant = {
  name: string;
  /** The Participant prompt, if there is one. */
  prompt?: string;
};

/** One thing a persona sent, with everything that should be stored about it. */
export type Sent = {
  text: string;
  /** The keys the persona meant to press; none for a rating. */
  planned: KeyPress[];
  /** The key presses the page received while the message was written. */
  keys: ReceivedKey[];
  /** The computer's clock before the first key and after sending. */
  from: number;
  until: number;
  /** The request for the Question that it led to; a rating leads to none. */
  call: ModelCall | null;
  /** All requests it led to, in order: the evaluators' as well. */
  calls: ModelCall[];
};

/** What happened in one Exchange, in order. */
export type HeldExchange = { exchange: ProtocolExchange; sent: Sent[] };
export type HeldInteraction = {
  interaction: ProtocolInteraction;
  exchanges: HeldExchange[];
};

const plain = (markdown: string): string =>
  // enough of Markdown to find a cue's text on the screen
  markdown.replace(/[*_]+/g, '').replace(/\s+/g, ' ').trim();

/** The text of the Exchange that is on the screen, without line breaks. */
const shownText = async ({ page }: App): Promise<string> =>
  (await page.locator('body').innerText()).replace(/\s+/g, ' ');

/** Writes and sends one reply, and waits for the Interviewer's Question. */
export async function replyTo(
  app: App,
  exchange: ProtocolExchange,
  persona: Persona,
  random: Random,
): Promise<Sent> {
  const { page, model } = app;
  const before = model.chats.length;
  const from = Date.now();
  const planned: KeyPress[] = [];
  for (const action of persona.reply(random)) {
    if (action.do === 'type') {
      await play(page, action.keys);
      planned.push(...action.keys);
    } else if (action.with === 'Enter') {
      const enter = { key: 'Enter', wait: 0.2 };
      await play(page, [enter]);
      planned.push(enter);
    } else {
      await page.getByRole('button', { name: 'Send' }).click();
    }
  }
  const until = Date.now();
  const question = (): ModelCall | undefined =>
    model.chats.slice(before).find((call) => !isJudging(exchange, call));
  await expect.poll(question).toBeTruthy();
  const call = question() as ModelCall;
  // it appears once the evaluators have judged the conversation with it
  await expect(page.getByText(String(call.answer))).toBeVisible();
  return {
    text: typed(planned),
    planned,
    keys: await takeKeys(page),
    from,
    until,
    call,
    calls: model.chats.slice(before),
  };
}

/** Gives a rating. It is stored, but the Interviewer does not answer it. */
async function rate(
  { page }: App,
  { rating, wait }: ReturnType<Persona['rate']>,
): Promise<Sent> {
  const from = Date.now();
  await pause(wait);
  await page.getByRole('radio', { name: String(rating) }).click();
  await page.getByRole('button', { name: 'Submit' }).click();
  return {
    text: String(rating),
    planned: [],
    keys: await takeKeys(page),
    from,
    until: Date.now(),
    call: null,
    calls: [],
  };
}

async function holdExchange(
  app: App,
  persona: Persona,
  exchange: ProtocolExchange,
  extraReplies: number,
  random: Random,
): Promise<HeldExchange> {
  const { page } = app;
  await expect.poll(() => shownText(app)).toContain(plain(exchange.cue));
  const done = page.getByRole('alert').getByRole('button', { name: 'Done' });
  const sent: Sent[] = [];

  if (exchange.inputType === 'scale') {
    sent.push(await rate(app, persona.rate(random)));
  } else {
    while (!firedWith({ exchange, sent })) {
      // the Trigger must not have fired before the reply that it needs
      await expect(done).toBeHidden();
      sent.push(await replyTo(app, exchange, persona, random));
    }
    for (let n = 0; n < extraReplies; n += 1) {
      await expect(done).toBeVisible();
      sent.push(await replyTo(app, exchange, persona, random));
    }
  }
  await expect(done).toBeVisible();
  expect(await shownText(app)).toContain(plain(exchange.messageOnComplete));
  await done.click();
  return { exchange, sent };
}

/**
 * Takes the persona through an Interaction, from the link on the Experiment's
 * page to the message at the end, and returns what the persona did. In each
 * of the first `extraReplies` Exchanges, the persona replies once more after
 * the Trigger has fired.
 */
export async function holdInteraction(
  app: App,
  persona: Persona,
  participant: Participant,
  interaction: ProtocolInteraction,
  extraReplies = 0,
): Promise<HeldInteraction> {
  const { page, model } = app;
  const callsBefore = model.chats.length;
  const random = randomFor(persona, interaction.key);
  const start = await interactionLink(
    app,
    participant.name,
    interaction.name,
    'Start',
  );
  await start.click();
  await expect
    .poll(() => shownText(app))
    .toContain(plain(interaction.participantInstructions));
  await recordKeys(page);
  await page.getByRole('button', { name: 'Start' }).click();

  const exchanges: HeldExchange[] = [];
  for (const [index, exchange] of interaction.exchanges.entries()) {
    exchanges.push(
      await holdExchange(
        app,
        persona,
        exchange,
        Number(index < extraReplies),
        random,
      ),
    );
  }
  await expect
    .poll(() => shownText(app))
    .toContain(plain(interaction.participantInstructionsOnComplete));
  await page.getByRole('link', { name: 'Back' }).click();
  // every request belongs to a reply; a rating leads to none
  const calls = exchanges.flatMap(({ sent }) =>
    sent.flatMap((item) => item.calls),
  );
  expect(model.chats).toHaveLength(callsBefore + calls.length);
  return { interaction, exchanges };
}
