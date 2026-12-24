// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import * as channels from '../../src/shared/channels';
import type { App } from '../app/app';
import type { Row } from '../app/database';
import { make } from '../app/make';
import { ask, saveKeys } from '../app/prepare';
import { RESEARCHER } from '../app/screens';
import { expect, test } from '../app/test';
import {
  type Check,
  NOTHING,
  NOW,
  type Values,
  byQuery,
  channel,
  expectAsStored,
  expectChange,
  expectSince,
  handedOut,
  refuses,
  rowOf,
  running,
} from '../checks/channels';

/**
 * The channels for what researchers set up and for interviews. The others are
 * in `services.spec.ts`.
 */
const COLLEAGUE = 'colleague@example.org';

const byId = (id?: string): Values => ({ id });

const existing = new Set<string>(Object.values(channels));

/** A test for a channel, if there is one: not everything can be changed. */
function testIfAny(name: string, checks: Record<string, Check>): void {
  if (existing.has(name)) {
    test(...channel(name, checks));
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
  /** Everything that one can be made of, if there is a request for that. */
  values?: (app: App) => Promise<Values>;
  /** Where the entries are kept that it refers to, by the name in `values`. */
  links?: Record<string, string>;
  /** The table that is written last when one is made of several parts. */
  last?: string;
  /** Whether it has a language model of its own. */
  hasModel?: boolean;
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
  hasModel: values === model,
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
    last: 'interaction_template_exchange_template',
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
    last: 'experiment_interaction_template',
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
    last: 'simulation_interaction_template',
  },
];

const INSTANCES: Kind[] = [
  {
    channel: 'interaction',
    many: 'interaction:get:many',
    list: 'interactions',
    table: 'interaction',
    about: byQuery,
    make: async (app, _name, { email } = {}) =>
      (await running(app, email as string)).interaction,
  },
  {
    channel: 'exchange',
    many: 'exchanges:get:many',
    list: 'exchanges',
    table: 'exchange',
    about: byQuery,
    make: async (app, _name, { email } = {}) =>
      (await running(app, email as string)).exchanges[0],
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

/** An agent with a model that cannot be used is not stored, not even in part. */
const refusesModel =
  (name: string, params: Values): Check =>
  async (app) => {
    for (const [wrong, reason] of [
      [{ provider: 'nobody' }, 'Unknown language model provider: nobody'],
      [{ ...model, baseUrl: 'nowhere' }, 'base URL'],
      [{ ...model, parameters: { temperature: 3 } }, 'Temperature'],
    ] as const) {
      await refuses(name, { ...params, ...wrong })(app);
      const { reply } = await app.send(name, { ...params, ...wrong });
      expect(reply).toEqual({ error: expect.stringContaining(reason) });
    }
  };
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
      const values = { ...ownValues, ...(await kind.values?.(app)) } as Values;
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
      const row = await rowOf(app, table, idOf(reply));
      for (const key of references) {
        if (!(key in links)) expect(row[`${key}Id`], key).toBeNull();
      }
      expect(Object.values(await linked(app, String(row.id))).flat()).toEqual(
        [],
      );
    };

  testIfAny(`${kind.channel}:get:one`, readsOne(kind));

  testIfAny(kind.many, listsAll(kind));

  const post = `${kind.channel}:post:one`;
  testIfAny(post, {
    async normal(app) {
      const values = { ...ownValues, ...(await kind.values?.(app)) };
      const { reply } = await app.send(post, { email: RESEARCHER, ...values });
      const id = idOf(reply);
      const row = await rowOf(app, table, id);
      const expected: Values = { email: RESEARCHER };
      const lists: Values = {};
      for (const [key, value] of Object.entries(values)) {
        if (key in links) lists[key] = [value].flat().sort();
        else expected[`${key}Id` in row ? `${key}Id` : key] = value;
      }
      expect(handedOut(row)).toMatchObject(expected);
      expect(await linked(app, id)).toEqual(lists);
    },
    'no-parameters': refuses(post),
    'no-email': refuses(post, { ...ownValues }),
    'wrong-email': refuses(post, { ...ownValues, email: 'nobody' }),
    ...(kind.hasModel
      ? {
          'wrong-model': refusesModel(post, {
            email: RESEARCHER,
            ...ownValues,
          }),
        }
      : {}),
    ...(table === 'agent'
      ? {}
      : {
          'left-out': refersTo(null),
          'unknown-reference': refersTo(NOTHING),
        }),
    ...(kind.last
      ? {
          async 'all-or-nothing'(app: App): Promise<void> {
            const values = { ...ownValues, ...(await kind.values?.(app)) };
            await app.database.change(
              `CREATE TRIGGER full BEFORE INSERT ON ${kind.last}
                BEGIN SELECT RAISE(ABORT, 'database or disk is full'); END`,
            );
            try {
              await refuses(post, { email: RESEARCHER, ...values })(app);
            } finally {
              await app.database.change('DROP TRIGGER full');
            }
          },
        }
      : {}),
  });

  testIfAny(`${kind.channel}:delete:one`, deletesOne(kind));

  const patch = `${kind.channel}:patch:one`;
  testIfAny(patch, {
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
    ...(kind.hasModel
      ? {
          async 'wrong-model'(app: App): Promise<void> {
            const id = await kind.make(app, 'One');
            await refusesModel(patch, { id, name: 'New' })(app);
          },
        }
      : {}),
  });
}

// the same for agents of any kind
const anyAgent = { ...AGENTS[0], many: 'agents:get' };
test(...channel('agent:get', readsOne(anyAgent, 'agent:get')));
test(...channel('agent:delete', deletesOne(anyAgent, 'agent:delete')));
test(...channel('agents:get', listsAll(anyAgent, false)));

test(
  ...channel('interaction:start', {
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
  }),
);

const setCurrent = 'interaction:set:current_exchange';
test(
  ...channel(setCurrent, {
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
  }),
);

test(
  ...channel('exchange:start', {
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
  }),
);

test(
  ...channel('exchange:complete', {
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
  }),
);

test(
  ...channel('exchange:dismiss', {
    async normal(app) {
      const { interaction, exchanges } = await running(app);
      await ask(app, 'interaction:start', { id: interaction });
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
  }),
);

test(
  ...channel('exchange:triggers:check', {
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
  }),
);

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

test(
  ...channel('message:post', {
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
      expectSince(row.createdAt, from);
      after.message = after.message.filter((candidate) => candidate !== row);
      expect(after).toEqual(before);
    },
    'no-parameters': refuses('message:post'),
    'no-sender': async (app) =>
      refuses('message:post', { ...(await reply(app)), sender: undefined })(
        app,
      ),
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
  }),
);

test(
  ...channel('messages:get', {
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
  }),
);

test(
  ...channel('response:generate', {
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
  }),
);

const PRESS = { key: 'T', timestamp: 1234, timeOrigin: 1798000000000.5 };

test(
  ...channel('event:key:press:post:many', {
    async normal(app) {
      const { id } = await ask<{ id: string }>(
        app,
        'message:post',
        await reply(app),
      );
      await ask(app, 'event:key:press:post:many', {
        messageId: id,
        keyPressEvents: [PRESS],
      });
      const rows = await app.database.all(
        'SELECT * FROM event WHERE messageId = ?',
        id,
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject(PRESS);
    },
    'no-parameters': refuses('event:key:press:post:many'),
    'no-message': refuses('event:key:press:post:many', {
      keyPressEvents: [PRESS],
    }),
    'unknown-message': refuses('event:key:press:post:many', {
      messageId: NOTHING,
      keyPressEvents: [PRESS],
    }),
  }),
);
