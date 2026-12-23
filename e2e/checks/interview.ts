// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { expect } from '@playwright/test';

import type { App } from '../app/app';
import {
  type HeldExchange,
  type HeldInteraction,
  type Participant,
  type Sent,
  messagesOf,
} from '../app/interview';
import { SPEED } from '../app/keyboard';
import { API_KEY } from '../app/screens';
import type { ModelCall } from '../model/simulatedModel';
import type { Protocol, ProtocolExchange } from './protocol';
import {
  type ExpectedRequest,
  OPENING,
  type Turn,
  expectedRequest,
} from './providers';
import type {
  StoredExchange,
  StoredKey,
  StoredMessage,
  StoredSession,
} from './sessions';
import { type Fired, MET, firedWith, isJudging } from './triggers';

/**
 * Compares what a persona did and what the simulated model received with what
 * the app was configured to do and with what it stored.
 */

/** Everything that decides the prompts of an Exchange. */
type Context = {
  protocol: Protocol;
  participant: Participant;
  interactionPrompt: string;
  exchange: ProtocolExchange;
};

/** The prompt layers in the order of the QuIET model, without blank ones. */
const layersOf = ({
  protocol,
  participant,
  interactionPrompt,
  exchange,
}: Context): { layer: string; content: string }[] =>
  [
    { layer: 'interviewer', content: exchange.interviewer.prompt },
    { layer: 'experiment', content: protocol.prompt },
    { layer: 'participant', content: participant.prompt ?? '' },
    { layer: 'interaction', content: interactionPrompt },
    { layer: 'exchange', content: exchange.prompt },
  ].filter(({ content }) => content.trim());

const answerOf = (call: ModelCall): string => {
  const { answer } = call;
  if (typeof answer === 'string') return answer;
  if ('text' in answer) return answer.text;
  throw new Error('this call was answered with a failure');
};

/** The conversation as it was when the nth reply was sent. */
const historyBefore = (held: HeldExchange, n: number): Turn[] => [
  ...(held.exchange.cue
    ? [{ role: 'assistant' as const, content: held.exchange.cue }]
    : []),
  ...messagesOf(held)
    .slice(0, held.sent[n].order.reply)
    .map(({ item, isReply }) =>
      isReply
        ? { role: 'user' as const, content: item.text }
        : {
            role: 'assistant' as const,
            content: answerOf(item.call as ModelCall),
          },
    ),
];

/**
 * The criteria in the order in which they were judged. The app does not
 * promise any, and it changes no outcome: the first "Yes" ends the Exchange.
 */
function criteriaIn(
  calls: ModelCall[],
  { criteria }: ProtocolExchange,
): ProtocolExchange['criteria'] {
  const position = ({ criterion }: { criterion: string }): number => {
    const words = JSON.stringify(criterion);
    const index = calls.findIndex(({ body }) =>
      JSON.stringify(body).includes(words),
    );
    return index < 0 ? calls.length : index;
  };
  return [...criteria].sort((a, b) => position(a) - position(b));
}

/**
 * What the evaluators should be asked about a conversation, one criterion
 * after the other: each gets its own prompt, its criterion, what the
 * Interviewer was told, and the conversation as text.
 */
const judging = (
  { exchange, interactionPrompt }: Context,
  criteria: ProtocolExchange['criteria'],
  conversation: Turn[],
): ExpectedRequest[] =>
  criteria.map(({ criterion, evaluator }) => {
    const transcript = conversation.map(
      ({ role, content }) =>
        `${role === 'user' ? 'Participant' : 'Assistant'}: ${content}\n\n`,
    );
    return expectedRequest(
      evaluator.model,
      [evaluator.prompt],
      [
        criterion,
        `Assistant's Description: ${exchange.interviewer.prompt}`,
        `Instructions: ${interactionPrompt} ${exchange.prompt}`,
        `Conversation: ${transcript.join('')}`,
      ].map((content) => ({ role: 'user', content })),
      API_KEY,
    );
  });

/** What the provider should receive after the nth message of an Exchange. */
const requestFor = (
  context: Context,
  held: HeldExchange,
  n: number,
): ExpectedRequest =>
  expectedRequest(
    context.exchange.interviewer.model,
    layersOf(context).map(({ content }) => content),
    [...historyBefore(held, n), { role: 'user', content: held.sent[n].text }],
    API_KEY,
  );

/**
 * All requests that the nth message should lead to. As long as the Trigger
 * has not fired, the evaluators judge the conversation twice: before the next
 * Question and with it. The first "Yes" ends it.
 */
function requestsAfter(
  context: Context,
  held: HeldExchange,
  n: number,
): ExpectedRequest[] {
  const { exchange, sent } = held;
  const { call, calls } = sent[n];
  if (!call) return [];
  const question = requestFor(context, held, n);
  const fired = firedWith(held);
  if (fired && (fired.n < n || (fired.n === n && fired.by === 'replies'))) {
    return [question];
  }
  const turns: Turn[] = [
    ...historyBefore(held, n),
    { role: 'user', content: sent[n].text },
  ];
  const criteria = criteriaIn(calls, exchange);
  const all = [
    ...judging(context, criteria, turns),
    question,
    ...judging(context, criteria, [
      ...turns,
      { role: 'assistant', content: answerOf(call) },
    ]),
  ];
  const met = calls.findIndex(
    (item) => isJudging(exchange, item) && item.answer === MET,
  );
  if (met < 0) return all;
  const asked = exchange.criteria.length;
  return met < asked
    ? [...all.slice(0, met + 1), question]
    : all.slice(0, met + 1);
}

/**
 * Every request held exactly the configured prompts and the messages of its
 * own Exchange, and nothing else; and there was no other request.
 */
export function expectPrompts(
  protocol: Protocol,
  participant: Participant,
  held: HeldInteraction[],
): void {
  for (const { interaction, exchanges } of held) {
    for (const heldExchange of exchanges) {
      const { exchange, sent } = heldExchange;
      const context = {
        protocol,
        participant,
        interactionPrompt: interaction.prompt,
        exchange,
      };
      for (const [index, { calls }] of sent.entries()) {
        const about = `after message ${index + 1} of ${exchange.name}`;
        const expected = requestsAfter(context, heldExchange, index);
        expect(calls.length, `requests ${about}`).toBe(expected.length);
        for (const [i, request] of expected.entries()) {
          const { body, provider, path, headers } = request;
          expect(calls[i].body, `request ${i + 1} ${about}`).toEqual(body);
          expect(calls[i]).toMatchObject({
            method: 'POST',
            provider,
            path,
            headers,
          });
        }
      }
    }
  }
}

/**
 * How far the clocks of the tests and of the app may be apart. On Windows,
 * Chromium runs its own between two looks at the system's.
 */
export const CLOCKS_MS = 50;

/**
 * To a millionth of a millisecond. Browsers say when a key was pressed to a
 * tenth of a millisecond, followed by the noise of floating-point numbers. The
 * app writes numbers into its database as text, which SQLite turns back into
 * numbers with less precise arithmetic on some systems (Windows for one), so
 * the last digit of that noise can change.
 */
const withoutNoise = ({
  key,
  timestamp,
}: StoredKey): Omit<StoredKey, 'timeOrigin'> => ({
  key,
  timestamp: Number(timestamp.toFixed(6)),
});

/** The app stored the key presses that the page received, with their times. */
function expectKeys(sent: Sent, stored: StoredMessage): void {
  expect(stored.keys.map(withoutNoise)).toEqual(sent.keys.map(withoutNoise));
  // the app reads the clock a moment after the tests do
  const apart = stored.keys.map(({ timeOrigin }, index) =>
    Math.abs((timeOrigin as number) - sent.keys[index].timeOrigin),
  );
  expect(Math.max(0, ...apart)).toBeLessThan(CLOCKS_MS);

  // the page received the keys that the persona pressed, …
  const planned = sent.planned.filter(({ hold }) => hold !== 'up');
  if (!planned.length) return;
  expect(sent.keys.map(({ key }) => key)).toEqual(
    planned.map(({ key }) => key),
  );
  // … with at least the persona's pauses between them, sped up; timers and
  // the browser's clock are precise to about a millisecond
  const tooFast = planned.flatMap(({ key, wait }, index) => {
    if (!index) return [];
    const gap = sent.keys[index].timestamp - sent.keys[index - 1].timestamp;
    return gap < (wait * 1000) / SPEED - 2 ? [{ key, wait, gap }] : [];
  });
  expect(tooFast, 'keys recorded faster than they were pressed').toEqual([]);

  // absolute times: between the clock's before the first key and after sending
  const [first, last] = [sent.keys[0], sent.keys[sent.keys.length - 1]];
  expect(first.timeOrigin + first.timestamp).toBeGreaterThan(
    sent.from - CLOCKS_MS,
  );
  expect(last.timeOrigin + last.timestamp).toBeLessThan(sent.until + CLOCKS_MS);
}

function expectExchange(
  context: Context,
  held: HeldExchange,
  stored: StoredExchange,
): void {
  const { exchange, sent } = held;
  const messages = [...stored.messages];

  if (exchange.cue) {
    const cue = messages.shift();
    expect(cue).toMatchObject({
      role: 'interviewer',
      content: exchange.cue,
      generation: null,
      keys: [],
    });
  }
  const { provider, model, baseUrl } = exchange.interviewer.model;
  const cues = stored.messages.length - messages.length;
  const replies: StoredMessage[] = [];
  for (const { item, n, isReply } of messagesOf(held)) {
    const message = messages.shift() as StoredMessage;
    if (isReply) {
      expect(message).toMatchObject({
        role: 'participant',
        content: item.text,
        inputType: exchange.inputType,
        generation: null,
      });
      expect(message.createdAt).toBeGreaterThanOrEqual(item.from - CLOCKS_MS);
      expectKeys(item, message);
      replies.push(message);
      continue;
    }

    const call = item.call as ModelCall;
    const question = message;
    expect(question).toMatchObject({
      role: 'interviewer',
      content: answerOf(call),
      keys: [],
    });
    const { requestedAt, respondedAt, ...generation } = question.generation ?? {
      requestedAt: '',
      respondedAt: '',
    };
    const { parameters, opened } = requestFor(context, held, n);
    expect(generation).toEqual({
      provider,
      model,
      parameters,
      ...(baseUrl ? { baseUrl } : {}),
      layers: layersOf(context),
      // the cue, what was said before, and the reply itself
      historyMessageIds: stored.messages
        .slice(0, cues + item.order.reply + 1)
        .map(({ id }) => id),
      ...(opened ? { notes: [expect.stringContaining(OPENING)] } : {}),
    });
    expect(Date.parse(requestedAt)).toBeGreaterThanOrEqual(
      replies[n].createdAt,
    );
    expect(Date.parse(requestedAt)).toBeLessThanOrEqual(
      call.receivedAt + CLOCKS_MS,
    );
    expect(Date.parse(respondedAt)).toBeGreaterThanOrEqual(
      call.receivedAt - CLOCKS_MS,
    );
    expect(question.createdAt).toBe(Date.parse(respondedAt));
  }
  expect(messages, 'messages that nobody wrote').toEqual([]);

  // the Trigger fired once, with the reply that it needed
  const fired = firedWith(held) as Fired;
  expect(stored).toMatchObject({
    started: true,
    completed: true,
    dismissed: true,
    completedBy: fired.by,
  });
  const deciding = sent[fired.n];
  const startedAt = stored.startedAt as number;
  const completedAt = stored.completedAt as number;
  // the page often asks twice to start an Exchange, and the later time stays:
  // the known bug "time-moves"
  expect(startedAt).toBeLessThanOrEqual(sent[0].until + CLOCKS_MS + 2_000);
  expect(completedAt).toBeGreaterThanOrEqual(deciding.from - CLOCKS_MS);
  const after = sent[fired.n + 1];
  if (after) expect(completedAt).toBeLessThanOrEqual(after.from + CLOCKS_MS);
  expect(stored.dismissedAt).toBeGreaterThanOrEqual(completedAt);
}

/** The app stored the whole session as it happened, and nothing more. */
export function expectSession(
  protocol: Protocol,
  participant: Participant,
  held: HeldInteraction[],
  stored: StoredSession | undefined,
): void {
  expect(stored?.participant).toBe(participant.name);
  expect(stored?.interactions).toHaveLength(held.length);
  for (const [i, { interaction, exchanges }] of held.entries()) {
    const storedInteraction = (stored as StoredSession).interactions[i];
    expect(storedInteraction).toMatchObject({ started: true, completed: true });
    expect(storedInteraction.exchanges).toHaveLength(exchanges.length);
    for (const [j, heldExchange] of exchanges.entries()) {
      expectExchange(
        {
          protocol,
          participant,
          interactionPrompt: interaction.prompt,
          exchange: heldExchange.exchange,
        },
        heldExchange,
        storedInteraction.exchanges[j],
      );
    }
    const [first, last] = [
      storedInteraction.exchanges[0],
      storedInteraction.exchanges[exchanges.length - 1],
    ];
    expect(storedInteraction.startedAt).toBeLessThanOrEqual(
      first.startedAt as number,
    );
    expect(storedInteraction.completedAt).toBeGreaterThanOrEqual(
      last.dismissedAt as number,
    );
  }
}

/** The log of an installed copy tells nobody who said what, nor any key. */
export function expectPrivateLog(
  app: App,
  participants: Participant[],
  held: HeldInteraction[],
  apiKey: string,
): void {
  const secrets = [
    apiKey,
    ...participants.map(({ name }) => name),
    ...held.flatMap(({ exchanges }) =>
      exchanges.flatMap(({ sent }) =>
        sent.flatMap(({ text, call }) => (call ? [text, answerOf(call)] : [])),
      ),
    ),
  ];
  const { log } = app;
  expect(log).not.toBe('');
  expect(secrets.filter((secret) => log.includes(secret))).toEqual([]);
}
