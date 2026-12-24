// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { expect } from '@playwright/test';

import type { ProtocolExchange, ProtocolInteraction } from '../checks/protocol';
import { firedWith, isJudging } from '../checks/triggers';
import type { ModelCall } from '../model/simulatedModel';
import { type Action, type Persona, randomFor } from '../personas/personas';
import type { Random } from '../personas/random';
import { type KeyPress, typed } from '../personas/typing';
import type { App } from './app';
import { chat, doneButton } from './chat';
import {
  type ReceivedKey,
  compose,
  paste,
  pause,
  play,
  recordKeys,
  takeKeys,
} from './keyboard';
import { goTo, interactionLink, signIn } from './screens';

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
  /** Which message of the Exchange it is, and which one the Question is. */
  order: { reply: number; question?: number };
};

/** What happened in one Exchange, in order. */
export type HeldExchange = { exchange: ProtocolExchange; sent: Sent[] };
export type HeldInteraction = {
  interaction: ProtocolInteraction;
  exchanges: HeldExchange[];
};

/** Where a persona is in its interview. */
type Place = HeldExchange & {
  participant: Participant;
  interaction: ProtocolInteraction;
  /** Its replies in the Exchanges before this one. */
  replies: number;
};

/** The replies and Questions of an Exchange after its cue, in their order. */
export const messagesOf = ({
  sent,
}: Pick<HeldExchange, 'sent'>): { item: Sent; n: number; isReply: boolean }[] =>
  sent
    .flatMap((item, n) => [
      { item, n, isReply: true, position: item.order.reply },
      ...(item.order.question === undefined
        ? []
        : [{ item, n, isReply: false, position: item.order.question }]),
    ])
    .sort((a, b) => a.position - b.position);

const plain = (markdown: string): string =>
  // enough of Markdown to find a cue's text on the screen
  markdown.replace(/[*_]+/g, '').replace(/\s+/g, ' ').trim();

/** The text of the Exchange that is on the screen, without line breaks. */
const shownText = async ({ page }: App): Promise<string> =>
  (await page.locator('body').innerText()).replace(/\s+/g, ' ');

/**
 * Waits until what is on the screen has been stored, which on a slow disk is
 * a moment later. Tests of their own check what gets lost until then.
 */
async function untilStored(
  { database }: App,
  { participant, interaction, exchange, sent }: Place,
): Promise<void> {
  const messages = messagesOf({ sent }).length + (exchange.cue ? 1 : 0);
  await expect
    .poll(() =>
      database.all(
        `SELECT exchange.started, COUNT(message.id) AS messages FROM exchange
           JOIN interaction ON interaction.id = exchange.interactionId
           JOIN agent ON agent.id = interaction.participantId
           LEFT JOIN message ON message.exchangeId = exchange.id
          WHERE agent.name = ? AND interaction.name = ? AND exchange.name = ?
          GROUP BY exchange.id`,
        participant.name,
        interaction.name,
        exchange.name,
      ),
    )
    .toEqual([{ started: 1, messages }]);
}

/**
 * Waits until the app has stored that the Interaction is over. Because of the
 * known bug `shown-before-stored`, it is on the screen before that, and a
 * busy computer takes seconds to store the key presses of a long reply.
 */
const untilOver = (
  { database }: App,
  participant: Participant,
  interaction: ProtocolInteraction,
): Promise<void> =>
  expect
    .poll(
      () =>
        database.all(
          `SELECT interaction.completed FROM interaction
             JOIN agent ON agent.id = interaction.participantId
            WHERE agent.name = ? AND interaction.name = ?`,
          participant.name,
          interaction.name,
        ),
      { timeout: 30_000 },
    )
    .toEqual([{ completed: 1 }]);

/** Goes away from the interview and comes back to it. */
async function leave(
  app: App,
  how: Extract<Action, { do: 'leave' }>['how'],
  place: Place,
): Promise<void> {
  const { participant, interaction } = place;
  const before = await chat(app);
  const [, experiment] = /experiments\/([^/]+)/.exec(app.page.url()) ?? [];
  if (how === 'reload') {
    await app.page.reload();
  } else {
    if (how === 'back') {
      await app.page.getByRole('link', { name: 'Back' }).click();
    } else {
      await untilStored(app, place);
      await (how === 'quit' ? app.close() : app.kill());
      await app.open();
      await signIn(app);
      await goTo(app, `/experiments/${experiment}`);
    }
    await (
      await interactionLink(app, participant.name, interaction.name, 'Resume')
    ).click();
  }
  await expect.poll(() => chat(app)).toEqual(before);
  if (how !== 'back') await recordKeys(app.page);
}

/** What was written and sent, before anybody has answered it. */
type Written = Omit<Sent, 'call' | 'calls' | 'order'>;

/** Does what the persona does for its next reply. */
async function write(
  app: App,
  actions: readonly Action[],
  place: Place,
): Promise<Written> {
  const from = Date.now();
  const planned: KeyPress[] = [];
  let text = '';
  for (const action of actions) {
    const { page } = app;
    switch (action.do) {
      case 'leave':
        await leave(app, action.how, place);
        break;
      case 'type':
        await play(page, action.keys);
        planned.push(...action.keys);
        text = typed(action.keys, text);
        break;
      case 'paste':
        planned.push(...(await paste(page, action.text, action.by)));
        text += action.text;
        break;
      case 'compose':
        await compose(page, action.steps, action.text);
        text += action.text;
        break;
      default:
        if (action.with === 'Enter') {
          const enter = { key: 'Enter', wait: 0.2 };
          await play(page, [enter]);
          planned.push(enter);
        } else {
          await page.getByRole('button', { name: 'Send' }).click();
        }
    }
  }
  const until = Date.now();
  return { text, planned, keys: await takeKeys(app.page), from, until };
}

/** The request for the next Question, after this many requests in all. */
async function questionAfter(
  { model }: App,
  exchange: ProtocolExchange,
  before: number,
): Promise<ModelCall> {
  const question = (): ModelCall | undefined =>
    model.chats.slice(before).find((call) => !isJudging(exchange, call));
  await expect.poll(question).toBeTruthy();
  return question() as ModelCall;
}

/** Writes and sends one reply, and waits for the Interviewer's Question. */
async function replyOnce(
  app: App,
  persona: Persona,
  random: Random,
  place: Place,
): Promise<Sent> {
  const { model } = app;
  const { exchange, sent } = place;
  const before = model.chats.length;
  const nth = place.replies + sent.length;
  const written = await write(app, persona.reply(random, nth), place);
  const call = await questionAfter(app, exchange, before);
  // it appears once the evaluators have judged the conversation with it; the
  // page is another one if the persona has left the app in between
  await expect(app.page.getByText(String(call.answer))).toBeVisible();
  const first = messagesOf(place).length;
  return {
    ...written,
    call,
    calls: model.chats.slice(before),
    order: { reply: first, question: first + 1 },
  };
}

/** Sends two replies, and only then gets the answers to both. */
async function replyTwice(
  app: App,
  persona: Persona,
  random: Random,
  place: Place,
): Promise<Sent[]> {
  const { page, model } = app;
  const { exchange, sent } = place;
  const first = messagesOf(place).length;
  const both: Sent[] = [];
  model.hold();
  for (const n of [0, 1]) {
    const before = model.chats.length;
    const nth = place.replies + sent.length + n;
    const written = await write(app, persona.reply(random, nth), place);
    const call = await questionAfter(app, exchange, before);
    both.push({
      ...written,
      call,
      calls: [call],
      order: { reply: first + n, question: first + 2 + n },
    });
  }
  for (const { call } of both) {
    model.release();
    await expect(page.getByText(String(call?.answer))).toBeVisible();
  }
  model.releaseAll();
  return both;
}

/** Gives a rating. It is stored, but the Interviewer does not answer it. */
async function rate(
  { page }: App,
  { rating, wait, instead }: ReturnType<Persona['rate']>,
): Promise<Sent> {
  const from = Date.now();
  await pause(wait);
  for (const choice of instead ? [instead, rating] : [rating]) {
    await page.getByRole('radio', { name: String(choice) }).click();
  }
  await page.getByRole('button', { name: 'Submit' }).click();
  return {
    text: String(rating),
    planned: [],
    keys: await takeKeys(page),
    from,
    until: Date.now(),
    call: null,
    calls: [],
    order: { reply: 0 },
  };
}

async function holdExchange(
  app: App,
  persona: Persona,
  place: Place,
  extraReplies: number,
  random: Random,
): Promise<HeldExchange> {
  const { exchange, sent } = place;
  await expect.poll(() => shownText(app)).toContain(plain(exchange.cue));

  if (exchange.inputType === 'scale') {
    sent.push(await rate(app, persona.rate(random)));
  } else {
    while (!firedWith({ exchange, sent })) {
      // the Trigger must not have fired before the reply that it needs
      await expect(doneButton(app)).toBeHidden();
      sent.push(
        ...(persona.sendsTwice
          ? await replyTwice(app, persona, random, place)
          : [await replyOnce(app, persona, random, place)]),
      );
    }
    for (let n = 0; n < extraReplies; n += 1) {
      await expect(doneButton(app)).toBeVisible();
      sent.push(await replyOnce(app, persona, random, place));
    }
  }
  await expect(doneButton(app)).toBeVisible();
  expect(await shownText(app)).toContain(plain(exchange.messageOnComplete));
  await doneButton(app).click();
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
  const { model } = app;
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
  await recordKeys(app.page);
  await app.page.getByRole('button', { name: 'Start' }).click();

  const exchanges: HeldExchange[] = [];
  let replies = 0;
  for (const [index, exchange] of interaction.exchanges.entries()) {
    const held = await holdExchange(
      app,
      persona,
      { participant, interaction, exchange, sent: [], replies },
      Number(index < extraReplies),
      random,
    );
    replies += held.sent.length;
    exchanges.push(held);
  }
  await expect
    .poll(() => shownText(app))
    .toContain(plain(interaction.participantInstructionsOnComplete));
  await app.page.getByRole('link', { name: 'Back' }).click();
  await untilOver(app, participant, interaction);
  // every request belongs to a reply; a rating leads to none
  const calls = exchanges.flatMap(({ sent }) =>
    sent.flatMap((item) => item.calls),
  );
  expect(model.chats).toHaveLength(callsBefore + calls.length);
  return { interaction, exchanges };
}
