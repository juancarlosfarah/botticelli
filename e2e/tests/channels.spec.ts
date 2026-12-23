// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { isDeepStrictEqual } from 'util';

import * as channels from '../../src/shared/channels';
import type { App } from '../app/app';
import type { Row } from '../app/database';
import { make } from '../app/make';
import { ask, saveKeys } from '../app/prepare';
import { RESEARCHER } from '../app/screens';
import { expect, test } from '../app/test';
import { covers, expectCase } from '../matrix/matrix';

/**
 * The channels through which the interface asks the main process for things,
 * without the interface: what they do with a request that makes sense, and
 * with one that does not. Such a request may only ever come from a mistake in
 * the interface, but then it must neither change anything, nor be answered
 * with something else, nor stay without an answer.
 */
type Values = Record<string, unknown>;
type Check = (app: App) => Promise<void>;

const COLLEAGUE = 'colleague@example.org';
/** The id of something that does not exist. */
const NOTHING = '00000000-0000-4000-8000-000000000000';

const byId = (id?: string): Values => ({ id });
const byQuery = (id?: string): Values => ({ query: { id } });

const existing = new Set<string>(Object.values(channels));

/** A test for a channel, which makes all its checks even if one fails. */
function channel(name: string, checks: Record<string, Check>): void {
  // not everything can be changed or deleted
  if (!existing.has(name) && name !== 'exchange:template:patch:one') return;
  const idOf = (kind: string): string => `channels/${name}/${kind}`;
  test(
    name,
    { annotation: covers(...Object.keys(checks).map(idOf)) },
    async ({ sharedApp: app }) => {
      const failures: string[] = [];
      for (const [kind, check] of Object.entries(checks)) {
        await test.step(kind, async () => {
          try {
            await expectCase(idOf(kind), () => check(app));
          } catch (error) {
            failures.push(`${idOf(kind)}: ${error}`);
          }
        });
      }
      expect(failures.join('\n\n')).toBe('');
    },
  );
}

/** Sends a request, and gives up once the app has answered later ones. */
async function trySend(
  app: App,
  name: string,
  params?: unknown,
): Promise<{ answered: boolean; reply: unknown }> {
  const late = async (): Promise<{ answered: boolean; reply: unknown }> => {
    await new Promise((resolve) => setTimeout(resolve, 100));
    for (let n = 0; n < 5; n += 1) {
      await app.request('trigger:get:one', byQuery(NOTHING));
    }
    return { answered: false, reply: null };
  };
  return Promise.race([app.send<unknown>(name, params), late()]);
}

/** A request with which the app cannot do anything: it answers, no more. */
const refuses =
  (name: string, ...params: unknown[]): Check =>
  async (app) => {
    const before = await app.database.everything();
    const { answered, reply } = await trySend(app, name, ...params);
    const problems = await app.takeErrors();
    const after = await app.database.everything();
    const text = JSON.stringify(reply) ?? '';
    expect({
      answered,
      problems: problems.map((problem) => problem.split('\n')[0]),
      changed: Object.keys(after).filter(
        (table) => !isDeepStrictEqual(after[table], before[table]),
      ),
      // entries that nobody has asked for
      shown: Object.keys(before).filter((table) =>
        before[table].some(({ id }) => id && text.includes(String(id))),
      ),
    }).toEqual({ answered: true, problems: [], changed: [], shown: [] });
  };

/** Stands for the time at which the app got a request. */
const NOW = Symbol('now');

const timeOf = (value: Row[string]): number =>
  Date.parse(`${String(value).replace(' ', 'T')}Z`);

/** A request that changes these values of these entries, and nothing else. */
async function expectChange(
  app: App,
  name: string,
  params: unknown,
  changes: Record<string, Record<string, Record<string, Row[string] | symbol>>>,
): Promise<unknown> {
  const expected = await app.database.everything();
  const from = Date.now();
  const { answered, reply } = await app.send(name, params);
  const until = Date.now();
  expect(answered, 'an answer').toBe(true);
  const after = await app.database.everything();
  for (const [table, entries] of Object.entries(changes)) {
    for (const [id, values] of Object.entries(entries)) {
      const old = expected[table].find((row) => row.id === id) as Row;
      const now = after[table].find((row) => row.id === id) as Row;
      for (const [key, value] of Object.entries(values)) {
        if (typeof value === 'symbol') {
          expect(timeOf(now[key]), key).toBeGreaterThanOrEqual(from);
          expect(timeOf(now[key]), key).toBeLessThanOrEqual(until);
          old[key] = now[key];
        } else {
          old[key] = value;
        }
      }
      if ('updatedAt' in old) old.updatedAt = now.updatedAt;
    }
  }
  expect(after).toEqual(expected);
  return reply;
}

/** A row as the app hands it out. */
const handedOut = (row: Row): Values =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      if (typeof value !== 'string') return [key, value];
      if (/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/.test(value)) {
        return [key, new Date(`${value.replace(' ', 'T')}Z`).toISOString()];
      }
      return [key, value.startsWith('{') ? JSON.parse(value) : value];
    }),
  );

const rowOf = async (app: App, table: string, id: string): Promise<Row> =>
  (await app.database.all(`SELECT * FROM "${table}" WHERE id = ?`, id))[0];

/** An entry in an answer has to say what is stored about it. */
function expectAsStored(answer: Values, row: Row): void {
  const entry: Values = JSON.parse(JSON.stringify(answer));
  for (const [key, value] of Object.entries(handedOut(row))) {
    const owner = key.replace(/Id$/, '');
    if (key === 'type') continue;
    if (key === owner) {
      const given = entry[key] ?? null;
      expect(typeof given === 'boolean' ? Number(given) : given, key).toEqual(
        value,
      );
    } else if (owner in entry) {
      const other = entry[owner] as { id: string } | null;
      expect(other ? other.id : null, key).toBe(value);
    }
  }
}

type Kind = {
  /** What its channels start with, and the one that lists them all. */
  channel: string;
  many: string;
  /** The name of the list in the answer. */
  list: string;
  table: string;
  /** How a request says which entry it is about. */
  about: (id?: string) => Values;
  make: (app: App, name: string, values?: Values) => Promise<string>;
  /** Everything that one can be made of. */
  values: (app: App) => Promise<Values>;
  /** Where the entries are kept that it refers to, by the name in `values`. */
  links?: Record<string, string>;
};

const model = {
  provider: 'openai-compatible',
  model: 'simulated-small',
  parameters: { temperature: 0.3, topP: 0.9, maxTokens: 300 },
  baseUrl: 'http://localhost:1234/v1',
};
const agent = (
  kind: string,
  makeOne: Kind['make'],
  values: Values = {},
): Kind => ({
  channel: `agent:${kind}`,
  many: `agents:${kind}:get:many`,
  list: 'agents',
  table: 'agent',
  about: byQuery,
  make: makeOne,
  values: async () => values,
});

const AGENTS = [
  agent('artificial:assistant', make.assistant, model),
  agent('artificial:evaluator', make.evaluator, model),
  agent('artificial:participant', make.artificialParticipant, {
    modelInstructions: 'You are Sam.',
  }),
  agent('human:assistant', make.humanAssistant),
  agent('human:participant', make.participant, {
    modelInstructions: 'Robin is a student.',
  }),
];

const TEMPLATES: Kind[] = [
  {
    channel: 'trigger',
    many: 'trigger:get:many',
    list: 'triggers',
    table: 'trigger',
    about: byQuery,
    make: make.trigger,
    values: async (app) => ({
      criteria: 'The participant says goodbye.',
      evaluator: await make.evaluator(app, 'Judge'),
    }),
  },
  {
    channel: 'exchange:template',
    many: 'exchange:template:get:many',
    list: 'exchangeTemplates',
    table: 'exchange_template',
    about: byId,
    make: make.exchangeTemplate,
    values: async (app) => ({
      instructions: 'Ask about the garden.',
      participantInstructionsOnComplete: 'Thank you.',
      assistant: await make.assistant(app, 'Interviewer'),
      triggers: [
        await make.trigger(app, 'One'),
        await make.trigger(app, 'Two'),
      ],
      cue: 'How is your garden?',
      inputType: 'voice',
      softLimit: 3,
      hardLimit: 5,
      timeLimit: 60,
    }),
    links: {
      triggers: `SELECT triggerId AS id FROM exchange_template_triggers_trigger
        WHERE exchangeTemplateId = ?`,
    },
  },
  {
    channel: 'interaction:template',
    many: 'interaction:template:get:many',
    list: 'interactionTemplates',
    table: 'interaction_template',
    about: byId,
    make: make.interactionTemplate,
    values: async (app) => ({
      modelInstructions: 'Be brief.',
      participantInstructions: 'Welcome.',
      participantInstructionsOnComplete: 'Goodbye.',
      exchangeTemplates: [
        await make.exchangeTemplate(app, 'One'),
        await make.exchangeTemplate(app, 'Two'),
      ],
    }),
    links: {
      exchangeTemplates: `SELECT exchangeTemplateId AS id
        FROM interaction_template_exchange_template
        WHERE interactionTemplateId = ?`,
    },
  },
  {
    channel: 'experiment',
    many: 'experiment:get:many',
    list: 'experiments',
    table: 'experiment',
    about: byQuery,
    make: make.experiment,
    values: async (app) => ({
      modelInstructions: 'The study is about gardens.',
      interactionTemplates: [
        await make.interactionTemplate(app, 'One'),
        await make.interactionTemplate(app, 'Two'),
      ],
      participants: [
        await make.participant(app, 'Robin'),
        await make.participant(app, 'Alex'),
      ],
    }),
    links: {
      interactionTemplates: `SELECT interactionTemplateId AS id
        FROM experiment_interaction_template WHERE experimentId = ?`,
      participants: `SELECT agentId AS id
        FROM experiment_participants_agent WHERE experimentId = ?`,
    },
  },
  {
    channel: 'simulation',
    many: 'simulation:get:many',
    list: 'simulations',
    table: 'simulation',
    about: byId,
    make: make.simulation,
    values: async (app) => ({
      interactionTemplates: [await make.interactionTemplate(app, 'One')],
      participants: [await make.artificialParticipant(app, 'Sam')],
    }),
    links: {
      interactionTemplates: `SELECT interactionTemplateId AS id
        FROM simulation_interaction_template WHERE simulationId = ?`,
      participants: `SELECT agentId AS id
        FROM simulation_participants_agent WHERE simulationId = ?`,
    },
  },
];

/** An Interaction of a participant, with its two Exchanges. */
async function running(
  app: App,
  email = RESEARCHER,
): Promise<{ interaction: string; exchanges: string[]; participant: string }> {
  const assistant = await make.assistant(app, 'Interviewer', { email });
  const participant = await make.participant(app, 'Robin', { email });
  const experiment = await make.experiment(app, 'Garden', {
    email,
    participants: [participant],
    interactionTemplates: [
      await make.interactionTemplate(app, 'Visit', {
        email,
        exchangeTemplates: [
          await make.exchangeTemplate(app, 'Flowers', { email, assistant }),
          await make.exchangeTemplate(app, 'Trees', { email, assistant }),
        ],
      }),
    ],
  });
  const [{ id }] = await app.database.all<{ id: string }>(
    'SELECT id FROM interaction WHERE experimentId = ?',
    experiment,
  );
  const exchanges = await app.database.all<{ id: string }>(
    'SELECT id FROM exchange WHERE interactionId = ? ORDER BY "order"',
    id,
  );
  return {
    interaction: id,
    exchanges: exchanges.map((exchange) => exchange.id),
    participant,
  };
}

const INSTANCES: Kind[] = [
  {
    channel: 'interaction',
    many: 'interaction:get:many',
    list: 'interactions',
    table: 'interaction',
    about: byQuery,
    make: async (app, _name, { email } = {}) =>
      (await running(app, email as string)).interaction,
    values: async (app) => ({ exchanges: [(await running(app)).exchanges[0]] }),
    links: { exchanges: 'SELECT id FROM exchange WHERE interactionId = ?' },
  },
  {
    channel: 'exchange',
    many: 'exchanges:get:many',
    list: 'exchanges',
    table: 'exchange',
    about: byQuery,
    make: async (app, _name, { email } = {}) =>
      (await running(app, email as string)).exchanges[0],
    values: async (app) => ({
      instructions: 'Ask about the garden.',
      cue: 'How is your garden?',
      assistant: await make.assistant(app, 'Interviewer'),
      triggers: await make.trigger(app, 'Goodbye'),
    }),
    links: {
      triggers: `SELECT triggerId AS id FROM exchange_triggers_trigger
        WHERE exchangeId = ?`,
    },
  },
];

const readsOne = (
  kind: Kind,
  name = `${kind.channel}:get:one`,
): Record<string, Check> => ({
  async normal(app): Promise<void> {
    const id = await kind.make(app, 'One');
    await kind.make(app, 'Another');
    const reply = await ask<Values>(app, name, kind.about(id));
    expect(reply.id).toBe(id);
    expectAsStored(reply, await rowOf(app, kind.table, id));
  },
  'no-parameters': refuses(name),
  'no-id': refuses(name, kind.about()),
  'unknown-id': refuses(name, kind.about(NOTHING)),
});

/** The list holds what a researcher has made, not what others have. */
const listsAll = (
  { many, list, table, make: makeOne }: Kind,
  sameType = true,
): Record<string, Check> => ({
  async normal(app): Promise<void> {
    const mine = [await makeOne(app, 'One'), await makeOne(app, 'Two')];
    const other = await makeOne(app, 'Three', { email: COLLEAGUE });
    const { type } = await rowOf(app, table, other);
    const stored = (
      await app.database.all(
        `SELECT * FROM "${table}" WHERE email = ?`,
        RESEARCHER,
      )
    ).filter((row) => !sameType || row.type === type);
    const answer = await ask<Values | Values[]>(app, many, {
      email: RESEARCHER,
    });
    const entries = Array.isArray(answer) ? answer : answer[list];
    const ids = (entries as Values[]).map(({ id }) => id);
    expect(ids).toEqual(expect.arrayContaining(mine));
    expect([...ids].sort()).toEqual(stored.map(({ id }) => id).sort());
  },
  'no-parameters': refuses(many),
  'no-email': refuses(many, {}),
});

const deletesOne = (
  { table, make: makeOne, channel: prefix }: Kind,
  name = `${prefix}:delete:one`,
): Record<string, Check> => ({
  async normal(app): Promise<void> {
    const id = await makeOne(app, 'One');
    await makeOne(app, 'Another');
    const before = await app.database.all(`SELECT id FROM "${table}"`);
    await ask(app, name, { id });
    expect(await app.database.all(`SELECT id FROM "${table}"`)).toEqual(
      before.filter((row) => row.id !== id),
    );
  },
  'no-parameters': refuses(name),
  'no-id': refuses(name, {}),
  'unknown-id': refuses(name, { id: NOTHING }),
});

const isId = (value: unknown): boolean => /^[0-9a-f-]{36}$/.test(`${value}`);

const ownValues = { name: 'Garden', description: 'About gardens.' };
const idOf = (reply: unknown): string => {
  const { id, experiment } = reply as { id: string; experiment?: Values };
  return id ?? experiment?.id;
};

for (const kind of [...AGENTS, ...TEMPLATES, ...INSTANCES]) {
  const { table, links = {} } = kind;
  const linked = async (app: App, id: string): Promise<Values> => {
    const lists: Values = {};
    for (const [key, sql] of Object.entries(links)) {
      const rows = await app.database.all(sql, id);
      lists[key] = rows.map((row) => row.id).sort();
    }
    return lists;
  };

  /** One that refers to nothing, or to something that does not exist. */
  const refersTo =
    (nothing: string | null): Check =>
    async (app) => {
      const values = { ...ownValues, ...(await kind.values(app)) } as Values;
      const references = Object.keys(values).filter((key) =>
        [values[key]].flat().every(isId),
      );
      for (const key of references) {
        const list = nothing ? [nothing] : [];
        values[key] = Array.isArray(values[key]) ? list : nothing;
      }
      const { answered, reply } = await app.send(`${kind.channel}:post:one`, {
        email: RESEARCHER,
        ...values,
      });
      expect(answered, 'an answer').toBe(true);
      await app.takeErrors();
      const row = await rowOf(app, table, idOf(reply));
      for (const key of references) {
        if (!(key in links)) expect(row[`${key}Id`], key).toBeNull();
      }
      expect(Object.values(await linked(app, String(row.id))).flat()).toEqual(
        [],
      );
    };

  channel(`${kind.channel}:get:one`, readsOne(kind));

  channel(kind.many, listsAll(kind));

  const post = `${kind.channel}:post:one`;
  channel(post, {
    async normal(app) {
      const values = { ...ownValues, ...(await kind.values(app)) };
      const { reply } = await app.send(post, { email: RESEARCHER, ...values });
      const id = idOf(reply);
      const row = await rowOf(app, table, id);
      const expected: Values = { email: RESEARCHER };
      const lists: Values = {};
      for (const [key, value] of Object.entries(values)) {
        if (key in links) lists[key] = [value].flat().sort();
        else expected[`${key}Id` in row ? `${key}Id` : key] = value;
      }
      // the known bug `same-channel-twice`: the handler for changes runs too
      if (post === 'exchange:template:post:one') await app.takeErrors();
      expect(handedOut(row)).toMatchObject(expected);
      expect(await linked(app, id)).toEqual(lists);
    },
    'no-parameters': refuses(post),
    'no-email': refuses(post, { ...ownValues }),
    'wrong-email': refuses(post, { ...ownValues, email: 'nobody' }),
    ...(table === 'agent'
      ? {}
      : {
          'left-out': refersTo(null),
          'unknown-reference': refersTo(NOTHING),
        }),
  });

  channel(`${kind.channel}:delete:one`, deletesOne(kind));

  const patch =
    kind.channel === 'exchange:template'
      ? channels.PATCH_ONE_EXCHANGE_TEMPLATE_CHANNEL
      : `${kind.channel}:patch:one`;
  channel(`${kind.channel}:patch:one`, {
    async normal(app) {
      const id = await kind.make(app, 'One');
      const reply = await expectChange(
        app,
        patch,
        { id, name: 'New' },
        { [table]: { [id]: { name: 'New' } } },
      );
      expectAsStored(reply as Values, await rowOf(app, table, id));
    },
    'no-parameters': refuses(patch),
    'no-id': refuses(patch, { name: 'New' }),
    'unknown-id': refuses(patch, { id: NOTHING, name: 'New' }),
  });
}

// the same for agents of any kind
const anyAgent = { ...AGENTS[0], many: 'agents:get' };
channel('agent:get', readsOne(anyAgent, 'agent:get'));
channel('agent:delete', deletesOne(anyAgent, 'agent:delete'));
channel('agents:get', listsAll(anyAgent, false));

channel('interaction:start', {
  async normal(app) {
    const { interaction: id } = await running(app);
    await expectChange(
      app,
      'interaction:start',
      { id },
      { interaction: { [id]: { started: 1, startedAt: NOW } } },
    );
  },
  async again(app) {
    const { interaction: id } = await running(app);
    await ask(app, 'interaction:start', { id });
    await expectChange(app, 'interaction:start', { id }, {});
  },
  'no-parameters': refuses('interaction:start'),
  'no-id': refuses('interaction:start', {}),
  'unknown-id': refuses('interaction:start', { id: NOTHING }),
});

const setCurrent = 'interaction:set:current_exchange';
channel(setCurrent, {
  async normal(app) {
    const { interaction, exchanges } = await running(app);
    await expectChange(
      app,
      setCurrent,
      { interactionId: interaction, currentExchangeId: exchanges[1] },
      { interaction: { [interaction]: { currentExchange: exchanges[1] } } },
    );
  },
  async 'unknown-exchange'(app) {
    const { interaction: interactionId } = await running(app);
    const params = { interactionId, currentExchangeId: NOTHING };
    await expectChange(app, setCurrent, params, {});
  },
  async 'of-another-interaction'(app) {
    const { interaction: interactionId } = await running(app);
    const [currentExchangeId] = (await running(app)).exchanges;
    const params = { interactionId, currentExchangeId };
    await expectChange(app, setCurrent, params, {});
  },
  'no-parameters': refuses(setCurrent),
  'no-id': refuses(setCurrent, {}),
  'unknown-id': refuses(setCurrent, {
    interactionId: NOTHING,
    currentExchangeId: NOTHING,
  }),
});

channel('exchange:start', {
  async normal(app) {
    const [id] = (await running(app)).exchanges;
    await expectChange(
      app,
      'exchange:start',
      { id },
      { exchange: { [id]: { started: 1, startedAt: NOW } } },
    );
  },
  async again(app) {
    const [id] = (await running(app)).exchanges;
    await ask(app, 'exchange:start', { id });
    await expectChange(app, 'exchange:start', { id }, {});
  },
  'no-parameters': refuses('exchange:start'),
  'no-id': refuses('exchange:start', {}),
  'unknown-id': refuses('exchange:start', { id: NOTHING }),
});

channel('exchange:complete', {
  async normal(app) {
    const [id] = (await running(app)).exchanges;
    const values = { completed: 1, completedAt: NOW, completedBy: 'manual' };
    await expectChange(
      app,
      'exchange:complete',
      { id },
      { exchange: { [id]: values } },
    );
  },
  async again(app) {
    const [id] = (await running(app)).exchanges;
    await ask(app, 'exchange:complete', { id });
    await expectChange(app, 'exchange:complete', { id }, {});
  },
  'no-parameters': refuses('exchange:complete'),
  'no-id': refuses('exchange:complete', {}),
  'unknown-id': refuses('exchange:complete', { id: NOTHING }),
});

channel('exchange:dismiss', {
  async normal(app) {
    const { interaction, exchanges } = await running(app);
    const [first, last] = exchanges;
    const values = { dismissed: 1, dismissedAt: NOW };
    await expectChange(
      app,
      'exchange:dismiss',
      { id: first },
      {
        exchange: { [first]: values },
        interaction: { [interaction]: { currentExchange: last } },
      },
    );
    await expectChange(
      app,
      'exchange:dismiss',
      { id: last },
      {
        exchange: { [last]: values },
        interaction: {
          [interaction]: {
            currentExchange: null,
            completed: 1,
            completedAt: NOW,
          },
        },
      },
    );
  },
  async again(app) {
    const [first] = (await running(app)).exchanges;
    await ask(app, 'exchange:dismiss', { id: first });
    await expectChange(app, 'exchange:dismiss', { id: first }, {});
  },
  'no-parameters': refuses('exchange:dismiss'),
  'no-id': refuses('exchange:dismiss', {}),
  'unknown-id': refuses('exchange:dismiss', { id: NOTHING }),
});

channel('exchange:triggers:check', {
  async normal(app) {
    const { exchanges, participant } = await running(app);
    const [id] = exchanges;
    await expectChange(app, 'exchange:triggers:check', { id }, {});
    await ask(app, 'message:post', {
      exchangeId: id,
      content: 'Tulips.',
      sender: { id: participant },
      inputType: 'text',
    });
    // one reply is enough for the Exchange of `make`
    const values = { completed: 1, completedAt: NOW, completedBy: 'replies' };
    await expectChange(
      app,
      'exchange:triggers:check',
      { id },
      { exchange: { [id]: values } },
    );
    await expectChange(app, 'exchange:triggers:check', { id }, {});
  },
  'no-parameters': refuses('exchange:triggers:check'),
  'no-id': refuses('exchange:triggers:check', {}),
  'unknown-id': refuses('exchange:triggers:check', { id: NOTHING }),
});

/** What the participant of a new Interaction may say. */
const reply = async (app: App): Promise<Values & { exchangeId: string }> => {
  const { exchanges, participant } = await running(app);
  return {
    exchangeId: exchanges[0],
    content: 'Tulips.',
    sender: { id: participant },
    inputType: 'text',
  };
};

channel('message:post', {
  async normal(app) {
    const { exchangeId, ...message } = await reply(app);
    const before = await app.database.everything();
    const from = Date.now();
    const { id } = await ask<{ id: string }>(app, 'message:post', {
      exchangeId,
      ...message,
    });
    const after = await app.database.everything();
    const row = after.message.find((candidate) => candidate.id === id) as Row;
    expect(row).toMatchObject({
      exchangeId,
      content: message.content,
      senderId: (message.sender as Values).id,
      inputType: 'text',
      generation: null,
    });
    expect(timeOf(row.createdAt)).toBeGreaterThanOrEqual(from);
    expect(timeOf(row.createdAt)).toBeLessThanOrEqual(Date.now());
    after.message = after.message.filter((candidate) => candidate !== row);
    expect(after).toEqual(before);
  },
  'no-parameters': refuses('message:post'),
  'no-sender': async (app) =>
    refuses('message:post', { ...(await reply(app)), sender: undefined })(app),
  'unknown-sender': async (app) =>
    refuses('message:post', {
      ...(await reply(app)),
      sender: { id: NOTHING },
    })(app),
  'no-exchange': async (app) =>
    refuses('message:post', {
      ...(await reply(app)),
      exchangeId: undefined,
    })(app),
  'unknown-exchange': async (app) =>
    refuses('message:post', {
      ...(await reply(app)),
      exchangeId: NOTHING,
    })(app),
});

channel('messages:get', {
  async normal(app) {
    const message = await reply(app);
    await running(app);
    const contents = ['Tulips.', 'And roses.', ''];
    for (const content of contents) {
      await ask(app, 'message:post', { ...message, content });
    }
    const { exchangeId } = message;
    const messages = await ask<Values[]>(app, 'messages:get', { exchangeId });
    expect(messages.map(({ content }) => content)).toEqual([
      'What about Flowers?',
      ...contents,
    ]);
    for (const entry of messages) {
      expectAsStored(entry, await rowOf(app, 'message', entry.id as string));
    }
  },
  'no-parameters': refuses('messages:get'),
  'no-id': refuses('messages:get', {}),
  'unknown-id': refuses('messages:get', { exchangeId: NOTHING }),
});

channel('response:generate', {
  async normal(app) {
    await saveKeys(app);
    const message = await reply(app);
    const { exchangeId } = message;
    await ask(app, 'message:post', message);
    const calls = app.model.chats.length;
    await ask(app, 'response:generate', { exchangeId });
    expect(app.model.chats).toHaveLength(calls + 1);
    const messages = await ask<Values[]>(app, 'messages:get', { exchangeId });
    expect(messages).toHaveLength(3);
  },
  'no-parameters': refuses('response:generate'),
  'no-id': refuses('response:generate', {}),
  'unknown-id': refuses('response:generate', { exchangeId: NOTHING }),
});

for (const [name, wrap] of [
  [
    'event:key:press:post:many',
    (one: Values): Values => ({ keyPressEvents: [one] }),
  ],
  [
    'event:key:press:post:one',
    (one: Values): Values => ({ keyPressEvent: one }),
  ],
] as const) {
  const press = { key: 'T', timestamp: 1234, timeOrigin: 1798000000000.5 };
  channel(name, {
    async normal(app) {
      const { id } = await ask<{ id: string }>(
        app,
        'message:post',
        await reply(app),
      );
      await ask(app, name, { messageId: id, ...wrap(press) });
      const rows = await app.database.all(
        'SELECT * FROM event WHERE messageId = ?',
        id,
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject(press);
    },
    'no-parameters': refuses(name),
    'no-message': refuses(name, wrap(press)),
    'unknown-message': refuses(name, { messageId: NOTHING, ...wrap(press) }),
  });
}
