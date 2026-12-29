// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { App } from '../app/app';
import { PROVIDERS } from '../app/build';
import {
  chat,
  doneButton,
  enter,
  reply,
  say,
  storedExchanges,
} from '../app/chat';
import { holdInteraction } from '../app/interview';
import { ask, prepare, saveKeys } from '../app/prepare';
import { API_KEY } from '../app/screens';
import { Talk } from '../app/talk';
import { expect, test } from '../app/test';
import { expectPrompts, expectSession } from '../checks/interview';
import { type Turn, expectedRequest } from '../checks/providers';
import { sessionsInDatabase } from '../checks/sessions';
import {
  type ModelPlan,
  oneInteraction,
  shortInterview,
} from '../experiments/plan';
import { covers, expectCase, interview } from '../matrix/matrix';
import type { Answer, ModelCall } from '../model/simulatedModel';
import { STUDY_PERSONAS } from '../personas/personas';

/**
 * What each provider is asked, and what the app makes of its answers and of
 * its failures.
 */
const IDS = Object.keys(PROVIDERS);

/** A model of this provider; the simulated server plays them all. */
const modelOf = (
  app: App,
  provider: string,
  model: string,
  parameters?: ModelPlan['parameters'],
): ModelPlan => ({
  provider,
  model,
  ...(provider === 'openai-compatible'
    ? { baseUrl: app.model.compatibleBaseUrl }
    : {}),
  ...(parameters ? { parameters } : {}),
});

/** Saves a key for every provider. */
async function saveAllKeys(app: App): Promise<void> {
  await saveKeys(app);
  await ask(app, 'llm:credential:save', {
    provider: 'openai-compatible',
    baseUrl: app.model.compatibleBaseUrl,
    apiKey: API_KEY,
  });
}

/** A conversation with a model that has a name of its own, to script it. */
type Scripted = {
  provider: string;
  plan: ModelPlan;
  talk: Talk;
  /** The answers to the next requests; after these, the usual ones. */
  next(...answers: Answer[]): void;
  calls(): ModelCall[];
};

/** Starts a conversation with each provider. */
async function talks(
  app: App,
  name: string,
  parameters?: ModelPlan['parameters'],
): Promise<Scripted[]> {
  const started: Scripted[] = [];
  for (const provider of IDS) {
    const plan = modelOf(
      app,
      provider,
      `simulated-${name}-${provider}`,
      parameters,
    );
    started.push({
      provider,
      plan,
      talk: await Talk.start(app, plan),
      next: (...answers) => app.model.nextFor(plan.model, ...answers),
      calls: () => app.model.chats.filter(({ model }) => model === plan.model),
    });
  }
  return started;
}

/** Does the same with every provider at the same time, as most of it is waiting. */
const withEach = async (
  all: Scripted[],
  check: (scripted: Scripted) => Promise<void>,
): Promise<void> => {
  await Promise.all(all.map(check));
};

/** The conversation as it is stored; only Questions have a record. */
const turnsOf = async (talk: Talk): Promise<Turn[]> =>
  (await talk.messages()).map(({ content, generation }, n) => ({
    role: n === 0 || generation ? 'assistant' : 'user',
    content,
  }));

// -------------------------------------------------------------- what is asked

for (const provider of IDS) {
  test(
    `a complete interview with ${PROVIDERS[provider]}`,
    {
      annotation: [
        ...covers(
          'paper/i8/normal',
          `providers/${provider}/normal`,
          `providers/${provider}/parameters`,
        ),
        ...interview('short', STUDY_PERSONAS[0]),
      ],
    },
    async ({ app }) => {
      await saveAllKeys(app);
      const { protocol, participants } = await prepare(
        app,
        shortInterview(
          modelOf(app, provider, 'simulated-large', {
            temperature: 0.7,
            topP: 0.95,
            maxTokens: 400,
          }),
        ),
        [{ name: 'Robin Example', prompt: 'They were alone.' }],
      );
      const held = [
        await holdInteraction(
          app,
          STUDY_PERSONAS[0],
          participants[0],
          protocol.interactions[0],
        ),
      ];
      expectPrompts(protocol, participants[0], held);
      const [session] = await sessionsInDatabase(app.database);
      expectSession(protocol, participants[0], held, session);
    },
  );
}

test(
  'parameters are sent at their limits too, such as a temperature of 0',
  { annotation: covers(...IDS.map((id) => `providers/${id}/limits`)) },
  async ({ sharedApp: app }) => {
    await saveAllKeys(app);
    for (const parameters of [
      { temperature: 0, topP: 0, maxTokens: 1 },
      { temperature: 2, topP: 1, maxTokens: 1_000_000 },
    ]) {
      const name = `limit-${parameters.temperature}`;
      await withEach(await talks(app, name, parameters), async (item) => {
        await item.talk.say('It was quiet.');
        const [, , question] = await item.talk.messages();
        const [call] = item.calls();
        const expected = expectedRequest(
          item.plan,
          Talk.LAYERS,
          (await turnsOf(item.talk)).slice(0, 2),
          API_KEY,
        );
        expect(call.body).toEqual(expected.body);
        expect(question.generation?.parameters).toEqual(expected.parameters);
      });
    }
  },
);

test(
  'a Question says which model wrote it, if the provider chose another',
  { annotation: covers(...IDS.map((id) => `providers/${id}/snapshot`)) },
  async ({ sharedApp: app }) => {
    await saveAllKeys(app);
    await withEach(await talks(app, 'alias'), async ({ plan, next, talk }) => {
      const snapshot = `${plan.model}-2026-01-31`;
      next({ text: 'What else?', model: snapshot }, 'And then?');
      await talk.say('It was quiet.');
      await talk.say('It still is.');
      const [, , first, , second] = await talk.messages();
      expect(first.generation).toMatchObject({
        model: plan.model,
        responseModel: snapshot,
      });
      expect(second.generation).toMatchObject({ model: plan.model });
      expect(second.generation).not.toHaveProperty('responseModel');
    });
  },
);

test(
  'an OpenAI-compatible server is asked at its own address, with its own key',
  {
    annotation: covers(
      'providers/openai-compatible/address',
      'providers/openai-compatible/own-key',
    ),
  },
  async ({ sharedApp: app }) => {
    const { url } = app.model;
    const servers = [
      { baseUrl: `${url}/one/v1`, path: '/one/v1/chat/completions' },
      { baseUrl: ` ${url}/two/v1/ `, path: '/two/v1/chat/completions' },
      { baseUrl: `${url}/`, path: '/chat/completions' },
    ];
    for (const [n, { baseUrl, path }] of servers.entries()) {
      const apiKey = `${API_KEY}-${n}`;
      const provider = 'openai-compatible';
      await ask(app, 'llm:credential:save', { provider, baseUrl, apiKey });
      const model = `simulated-address-${n}`;
      const talk = await Talk.start(app, { provider, baseUrl, model });
      await talk.say('It was quiet.');
      const calls = app.model.chats.filter((call) => call.model === model);
      expect(calls).toHaveLength(1);
      expect(calls[0]).toMatchObject({
        provider,
        path,
        headers: { authorization: `Bearer ${apiKey}` },
      });
      const [, , question] = await talk.messages();
      expect(question.generation?.baseUrl).toBe(
        baseUrl.trim().replace(/\/$/, ''),
      );
    }
  },
);

test(
  'the list of models',
  { annotation: covers(...IDS.map((id) => `providers/${id}/models`)) },
  async ({ sharedApp: app }) => {
    await saveAllKeys(app);
    const { models } = app.model;
    const LISTS: Record<
      string,
      { path: string; headers: (apiKey: string) => Record<string, string> }
    > = {
      openai: {
        path: '/v1/models',
        headers: (apiKey) => ({ authorization: `Bearer ${apiKey}` }),
      },
      anthropic: {
        path: '/v1/models?limit=1000',
        headers: (apiKey) => ({
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        }),
      },
      google: {
        path: '/v1beta/models?pageSize=1000',
        headers: (apiKey) => ({ 'x-goog-api-key': apiKey }),
      },
      'openai-compatible': {
        path: '/v1/models',
        headers: (apiKey) => ({ authorization: `Bearer ${apiKey}` }),
      },
    };
    try {
      app.model.models = ['simulated-b', 'simulated-a'];
      for (const provider of IDS) {
        const { baseUrl } = modelOf(app, provider, '');
        const list = (more = {}): Promise<unknown> =>
          app.request('llm:connection:test', { provider, baseUrl, ...more });
        const lastCall = (): ModelCall =>
          app.model.calls[app.model.calls.length - 1];
        const { path, headers } = LISTS[provider];

        // with the saved key, and with one that is not saved yet
        for (const [more, apiKey] of [
          [{}, API_KEY],
          [{ apiKey: ' sk-simulated-typed-now ' }, 'sk-simulated-typed-now'],
        ] as const) {
          const reply = (await list(more)) as { ok: boolean; models: string[] };
          expect(reply.ok).toBe(true);
          // models that cannot hold a conversation are left out
          expect([...reply.models].sort()).toEqual([
            'simulated-a',
            'simulated-b',
          ]);
          expect(lastCall()).toMatchObject({
            method: 'GET',
            provider,
            path,
            headers: headers(apiKey),
          });
        }

        // whoever tests a connection waits for the answer: nothing is retried
        for (const status of [401, 500]) {
          const before = app.model.calls.length;
          app.model.next({ status, message: `Not with ${API_KEY}.` });
          expect(await list()).toEqual({
            ok: false,
            error: expect.stringMatching(`HTTP ${status}.*Not with .redacted`),
          });
          expect(app.model.calls).toHaveLength(before + 1);
        }
      }
    } finally {
      app.model.models = models;
    }
  },
);

test(
  'without a key, only a server that needs none is asked',
  { annotation: covers(...IDS.map((id) => `providers/${id}/no-key`)) },
  async ({ app }) => {
    await withEach(await talks(app, 'no-key'), async (item) => {
      const { error } = await item.talk.say('It was quiet.');
      if (item.provider === 'openai-compatible') {
        expect(error).toBeUndefined();
        expect(item.calls()).toHaveLength(1);
        expect(item.calls()[0].headers).not.toHaveProperty('authorization');
      } else {
        expect(error).toContain(
          `No API key is saved for ${PROVIDERS[item.provider]}.`,
        );
        expect(item.calls()).toEqual([]);
      }
    });
  },
);

// ------------------------------------------------------------------- failures

/** What each provider's own way to give no text should lead to. */
const NO_TEXT: Record<string, { answer: Answer; error: RegExp }> = {
  refusal: {
    answer: { fault: 'refusal' },
    error: /declined to respond|was blocked/,
  },
  'no-answer': { answer: { fault: 'no-answer' }, error: /no answer|no text/ },
  'token-limit': {
    answer: { fault: 'token-limit' },
    error: /tokens|MAX_TOKENS/,
  },
  empty: { answer: { fault: 'empty' }, error: /no answer|no text|empty/ },
};

for (const [kind, { answer, error }] of Object.entries(NO_TEXT)) {
  test(
    `no Question comes from an answer without text (${kind})`,
    { annotation: covers(...IDS.map((id) => `providers/${id}/${kind}`)) },
    async ({ sharedApp: app }) => {
      await saveAllKeys(app);
      for (const item of await talks(app, kind)) {
        item.next(answer);
        const reply = await item.talk.say('It was quiet.');
        // the model has answered, so asking again would change nothing
        expect(item.calls()).toHaveLength(1);
        const stored = await item.talk.messages();
        await expectCase(`providers/${item.provider}/${kind}`, () => {
          expect(reply.error).toMatch(error);
          expect(stored.map(({ content }) => content)).toEqual([
            Talk.CUE,
            'It was quiet.',
          ]);
        });
      }
    },
  );
}

/** Timers may be a little early, and two clocks are not the same. */
const EARLY_MS = 50;

test(
  'what may pass is tried again, and otherwise the interview can go on',
  {
    annotation: covers(
      'providers/failures/retried',
      'providers/failures/given-up',
    ),
  },
  async ({ sharedApp: app }) => {
    await saveAllKeys(app);
    await withEach(await talks(app, 'retried'), async (item) => {
      const { calls, next, plan, talk } = item;
      for (const failures of [
        [{ status: 429 }, { fault: 'disconnect' }],
        [{ status: 500 }, { status: 529 }],
      ] as Answer[][]) {
        const before = calls().length;
        next(...failures, 'What did you hear?');
        const { content } = await talk.say('It was quiet.');
        expect(content).toBe('What did you hear?');
        const [first, second, third, ...more] = calls().slice(before);
        expect(more).toEqual([]);
        for (const again of [second, third]) {
          expect(again.body).toEqual(first.body);
          expect(again.headers).toEqual(first.headers);
        }
        // it waits longer each time
        const wait = second.receivedAt - first.receivedAt;
        const nextWait = third.receivedAt - second.receivedAt;
        expect(wait).toBeGreaterThanOrEqual(1_000 - EARLY_MS);
        expect(nextWait).toBeGreaterThanOrEqual(2_000 - EARLY_MS);
      }

      const before = calls().length;
      const overloaded = { status: 503, message: 'Simulated overload.' };
      next(overloaded, overloaded, overloaded);
      const { error } = await talk.say('It still is.');
      expect(error).toMatch(/HTTP 503.*Simulated overload\./);
      expect(calls()).toHaveLength(before + 3);

      await talk.say('Now there is a bird.');
      const turns = await turnsOf(talk);
      expect(turns.slice(5).map(({ role }) => role)).toEqual([
        'user',
        'user',
        'assistant',
      ]);
      // both replies are sent, the unanswered one as well
      expect(calls()[before + 3].body).toEqual(
        expectedRequest(plan, Talk.LAYERS, turns.slice(0, -1), API_KEY).body,
      );
    });
  },
);

test(
  'an answer that breaks off is asked for again',
  { annotation: covers('providers/failures/cut-off') },
  async ({ sharedApp: app }) => {
    await saveAllKeys(app);
    const all = await talks(app, 'cut-off');
    await expectCase('providers/failures/cut-off', () =>
      withEach(all, async ({ calls, next, talk }) => {
        next({ fault: 'cut-off' }, 'What did you hear?');
        const { content } = await talk.say('It was quiet.');
        expect(content).toBe('What did you hear?');
        expect(calls()).toHaveLength(2);
      }),
    );
  },
);

test(
  'a provider that names a time to wait is asked again only then',
  { annotation: covers('providers/failures/retry-after') },
  async ({ sharedApp: app }) => {
    await saveAllKeys(app);
    await withEach(await talks(app, 'patient'), async (item) => {
      const { calls, next, talk } = item;
      const seconds = (): string => '3';
      const date = (): string => new Date(Date.now() + 4_000).toUTCString();
      for (const kind of [seconds, date]) {
        const before = calls().length;
        let named = '';
        const retryAfter = (): string => (named = kind());
        next({ status: 429, retryAfter }, 'What did you hear?');
        const { content } = await talk.say('It was quiet.');
        expect(content).toBe('What did you hear?');
        const [first, second] = calls().slice(before);
        const from =
          kind === seconds
            ? first.receivedAt + 1_000 * Number(named)
            : Date.parse(named);
        // of its own accord, the app would ask again after a second
        expect(from - first.receivedAt).toBeGreaterThan(2_000);
        expect(second.receivedAt).toBeGreaterThanOrEqual(from - EARLY_MS);
      }
    });
  },
);

test(
  'what cannot pass is not tried again, and no message shows a key',
  {
    annotation: covers(
      'providers/failures/not-retried',
      'providers/failures/malformed',
      'providers/failures/key-not-shown',
    ),
  },
  async ({ sharedApp: app }) => {
    await saveAllKeys(app);
    await withEach(await talks(app, 'refused'), async (item) => {
      const { calls, next, talk } = item;
      for (const status of [400, 401, 403, 404, 413, 422]) {
        const before = calls().length;
        // providers do repeat the key that they were sent
        next({ status, message: `Simulated ${status} for ${API_KEY}.` });
        const { error } = await talk.say('It was quiet.');
        expect(error).toContain(`HTTP ${status}`);
        expect(error).toContain(`Simulated ${status} for [redacted]`);
        expect(calls()).toHaveLength(before + 1);
      }
      const before = calls().length;
      next({ fault: 'not-json' });
      const { error } = await talk.say('It was quiet.');
      expect(error).toContain('not JSON');
      expect(calls()).toHaveLength(before + 1);
    });
    expect(app.log).toContain('Simulated 401');
    expect(app.log).not.toContain(API_KEY);
  },
);

/** Lets the main process clean up its memory now, as it does now and then. */
const cleanUpMemory = (app: App): Promise<void> =>
  app.electron.evaluate(() => {
    const { appRequire } = (
      globalThis as unknown as {
        __botticelliE2E: { appRequire: NodeRequire };
      }
    ).__botticelliE2E;
    appRequire('v8').setFlagsFromString('--expose-gc');
    appRequire('vm').runInNewContext('gc')();
  });

test.describe(() => {
  test.use({ appOptions: { settings: { providerTimeoutMs: 1_000 } } });

  test(
    'a provider that does not answer in time is asked again, and then given up',
    { annotation: covers('providers/failures/timeout') },
    async ({ app }) => {
      await saveAllKeys(app);
      const all = await talks(app, 'silent');
      const silence: Answer = { fault: 'timeout' };
      await expectCase('providers/failures/timeout', () =>
        withEach(all, async ({ calls, next, talk }) => {
          next(silence, 'What did you hear?');
          const [{ content }] = await Promise.all([
            talk.say('It was quiet.'),
            // the wait has to end also if memory is cleaned up meanwhile
            expect
              .poll(() => calls().length)
              .toBe(1)
              .then(() => cleanUpMemory(app)),
          ]);
          expect(content).toBe('What did you hear?');
          expect(calls()).toHaveLength(2);

          next(silence, silence, silence);
          const { error } = await talk.say('It still is.');
          expect(error).toContain('timed out');
          expect(calls()).toHaveLength(5);
        }),
      );
    },
  );
});

test(
  'the participant learns that the model has failed, and can go on',
  {
    annotation: covers(
      'providers/failures/shown',
      'providers/failures/try-again',
      'providers/failures/goes-on',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(
      app,
      oneInteraction({ replies: 2 }, { cue: 'The second cue.' }),
    );
    await enter(app, prepared);
    const refusal: Answer = { status: 400, message: 'Simulated.' };
    app.model.next(refusal, refusal);
    await say(app, 'It was quiet.');
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('there was no answer');
    // the reason is not for the participant
    const reason = alert.getByText('Simulated.');
    await expect(reason).toBeHidden();
    await alert.getByText('For the person running the study').click();
    await expect(reason).toBeVisible();
    const texts = async (): Promise<string[]> =>
      (await chat(app)).map(({ text }) => text);
    const said = ['What did you see on part 1 of the way?', 'It was quiet.'];
    expect(await texts()).toEqual(said);

    // asking once more does not help the first time, …
    await alert.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => app.model.chats.length).toBe(2);
    await expect(alert).toContainText('Simulated.');
    expect(await texts()).toEqual(said);

    // … but then it does, with the same request
    await alert.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(texts).toHaveLength(3);
    await expect(alert).toBeHidden();
    const [first, , third] = app.model.chats;
    expect(third.body).toEqual(first.body);
    expect(await storedExchanges(app)).toMatchObject([
      { completed: false, messages: [{}, { content: said[1] }, {}] },
      {},
    ]);

    // the next reply is answered as well, and completes the Exchange
    await reply(app, 'It still is.');
    await doneButton(app).click();
    await expect(page.getByText('The second cue.')).toBeVisible();
  },
);

test(
  'an Exchange can be left although its last reply got no answer',
  { annotation: covers('providers/failures/last-reply') },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(
      app,
      oneInteraction({ replies: 1 }, { cue: 'The second cue.' }),
    );
    await enter(app, prepared);
    app.model.next({ status: 400, message: 'Simulated.' });
    await say(app, 'It was quiet.');
    await expect
      .poll(async () => (await storedExchanges(app))[0].completed)
      .toBe(true);
    await doneButton(app).click();
    await expect(page.getByText('The second cue.')).toBeVisible();
  },
);
