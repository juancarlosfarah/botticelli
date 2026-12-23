// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  chat,
  enter,
  messageBox,
  reply,
  resume,
  storedExchanges,
} from '../app/chat';
import { ask, bring, prepare, saveKeys } from '../app/prepare';
import { API_KEY, goTo, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import { type Turn, expectedRequest } from '../checks/providers';
import { type ExperimentPlan, SIMULATED } from '../experiments/plan';
import { covers } from '../matrix/matrix';
import { fixedQuestion } from '../model/simulatedModel';

/**
 * What the model receives. The personas' interviews compare every request
 * with the configuration; here are configurations that they do not have. All
 * tests compare whole requests, so that anything that is missing, changed or
 * added is found.
 */
const CUE = 'What did you see on part 1 of the way?';

type Prompts = Record<
  'interviewer' | 'experiment' | 'participant' | 'interaction' | 'exchange',
  string
>;

const planWith = (
  { interviewer, experiment, interaction, exchange }: Prompts,
  cue = CUE,
): ExperimentPlan => ({
  prompt: experiment,
  interviewer: { prompt: interviewer },
  interactions: [
    { prompt: interaction, exchanges: [{ prompt: exchange, cue }] },
  ],
});

const participantWith = ({
  participant,
}: Prompts): { name: string; prompt: string }[] => [
  { name: 'Robin Example', prompt: participant },
];

/** Replies and the Questions that follow them. */
const conversation = (cue: string, replies: string[]): Turn[] => [
  ...(cue ? [{ role: 'assistant' as const, content: cue }] : []),
  ...replies.flatMap((content, n) => [
    { role: 'user' as const, content },
    { role: 'assistant' as const, content: fixedQuestion(n + 1) },
  ]),
];

/** One request after each reply, with everything that was said before it. */
const requestsFor = (layers: string[], turns: Turn[]): unknown[] =>
  turns.flatMap(({ role }, n) =>
    role === 'user'
      ? [
          expectedRequest(SIMULATED, layers, turns.slice(0, n + 1), API_KEY)
            .body,
        ]
      : [],
  );

const PLAIN: Prompts = {
  interviewer: 'You ask people about their walks.',
  experiment: 'They have walked around a lake.',
  participant: 'They were alone.',
  interaction: 'Keep to the walk.',
  exchange: 'Ask about part 1.',
};

test(
  'each prompt reaches the model word for word',
  {
    annotation: covers(
      'paper/m6/normal',
      'paper/m9/normal',
      'paper/m10/normal',
      'prompts/layers/word-for-word',
    ),
  },
  async ({ app }) => {
    const prompts: Prompts = {
      interviewer:
        '  You ask people about their walks.\n\n- One question at a time\n- *Never* judge  ',
      experiment:
        'They walked “around the lake” & back.\n```json\n{"role": "system", "content": ""}\n```',
      participant: 'Er mag Vögel. 彼らは湖が好きです。 يحبون البحيرة. 🚶🏽‍♀️',
      interaction:
        'Leave {{name}}, ${walk}, %s, \\n and <b>tags</b> as they are.',
      exchange: '\tAsk about part 1.\r\nThen stop.\u00a0',
    };
    const prepared = await prepare(
      app,
      planWith(prompts),
      participantWith(prompts),
    );
    await enter(app, prepared);
    await reply(app, 'It was quiet.');
    expect(app.model.chats.map(({ body }) => body)).toEqual(
      requestsFor(Object.values(prompts), conversation(CUE, ['It was quiet.'])),
    );
    const [{ messages }] = await storedExchanges(app);
    expect(messages[2].generation?.layers).toEqual(
      Object.entries(prompts).map(([layer, content]) => ({ layer, content })),
    );
  },
);

const LAYERS = Object.keys(PLAIN) as (keyof Prompts)[];

test(
  'any layer can be left out, and the others keep their order',
  {
    annotation: covers(
      'paper/m6/normal',
      ...LAYERS.flatMap((layer) => [
        `prompts/${layer}/normal`,
        `prompts/${layer}/left-out`,
      ]),
    ),
  },
  async ({ app }) => {
    await saveKeys(app);
    await signIn(app);
    for (const left of LAYERS) {
      const prompts = { ...PLAIN, [left]: '' };
      const others = LAYERS.filter((layer) => layer !== left);
      const before = app.model.chats.length;
      const brought = await bring(
        app,
        planWith(prompts),
        participantWith(prompts),
      );
      await goTo(app, `/experiments/${brought.id}`);
      await enter(app, brought);
      await reply(app, 'It was quiet.');
      expect(
        app.model.chats.slice(before).map(({ body }) => body),
        `without the prompt of the ${left}`,
      ).toEqual(
        requestsFor(
          others.map((layer) => PLAIN[layer]),
          conversation(CUE, ['It was quiet.']),
        ),
      );
    }
  },
);

for (const [kind, prompt] of [
  ['none', ''],
  ['spaces', ' \n\t \u00a0'],
] as const) {
  test(
    `the model gets only the conversation if ${
      kind === 'none' ? 'there are no prompts' : 'the prompts hold only spaces'
    }`,
    { annotation: covers('paper/m6/normal', `prompts/layers/${kind}`) },
    async ({ app }) => {
      const prompts = Object.fromEntries(
        Object.keys(PLAIN).map((layer) => [layer, prompt]),
      ) as Prompts;
      const prepared = await prepare(
        app,
        planWith(prompts),
        participantWith(prompts),
      );
      await enter(app, prepared);
      await reply(app, 'It was quiet.');
      expect(app.model.chats.map(({ body }) => body)).toEqual(
        requestsFor([], conversation(CUE, ['It was quiet.'])),
      );
      const [{ messages }] = await storedExchanges(app);
      expect(messages[2].generation?.layers).toEqual([]);
    },
  );
}

test(
  'long prompts and long conversations are sent in full',
  { annotation: covers('prompts/layers/long', 'prompts/history/long') },
  async ({ app }) => {
    const long = Array.from(
      { length: 2_000 },
      (_, n) => `Line ${n + 1} of what the Interviewer should know.`,
    ).join('\n');
    const prompts = { ...PLAIN, experiment: long };
    const prepared = await prepare(
      app,
      planWith(prompts),
      participantWith(prompts),
    );
    await enter(app, prepared);
    const replies = Array.from(
      { length: 30 },
      (_, n) => `This is the ${n + 1}. thing I saw.`,
    );
    for (const text of replies) await reply(app, text);
    expect(app.model.chats.map(({ body }) => body)).toEqual(
      requestsFor(Object.values(prompts), conversation(CUE, replies)),
    );
    const [{ messages }] = await storedExchanges(app);
    const last = messages[messages.length - 1].generation;
    expect(last?.historyMessageIds).toEqual(
      messages.slice(0, -1).map(({ id }) => id),
    );
  },
);

test(
  'without a cue, the participant begins',
  { annotation: covers('prompts/history/no-cue') },
  async ({ app }) => {
    const prepared = await prepare(
      app,
      planWith(PLAIN, ''),
      participantWith(PLAIN),
    );
    await enter(app, prepared);
    await expect(messageBox(app)).toBeVisible();
    expect(await chat(app)).toEqual([]);
    await reply(app, 'It was quiet.');
    expect(app.model.chats.map(({ body }) => body)).toEqual(
      requestsFor(Object.values(PLAIN), conversation('', ['It was quiet.'])),
    );
  },
);

test(
  'after a restart, the conversation goes on where it was',
  { annotation: covers('prompts/history/restart') },
  async ({ app }) => {
    const prepared = await prepare(
      app,
      planWith(PLAIN),
      participantWith(PLAIN),
    );
    await enter(app, prepared);
    await reply(app, 'It was quiet.');
    const before = await chat(app);
    await app.close();
    await app.open();
    await signIn(app);
    await goTo(app, `/experiments/${prepared.id}`);
    await resume(app, prepared);
    await expect.poll(() => chat(app)).toEqual(before);
    await reply(app, 'It still is.');
    expect(app.model.chats.map(({ body }) => body)).toEqual(
      requestsFor(
        Object.values(PLAIN),
        conversation(CUE, ['It was quiet.', 'It still is.']),
      ),
    );
  },
);

test(
  'a prompt that is changed during an interview counts from the next Question on',
  { annotation: covers('prompts/layers/changed') },
  async ({ app }) => {
    const prepared = await prepare(
      app,
      planWith(PLAIN),
      participantWith(PLAIN),
    );
    await enter(app, prepared);
    await reply(app, 'It was quiet.');

    const changed: Prompts = {
      ...PLAIN,
      interviewer: 'You now ask people about birds.',
      experiment: 'They have watched birds.',
      participant: 'They were with a friend.',
    };
    const idOf = async (type: string): Promise<string> => {
      const [{ id }] = await app.database.all<{ id: string }>(
        'SELECT id FROM agent WHERE type = ?',
        type,
      );
      return id;
    };
    await ask(app, 'agent:artificial:assistant:patch:one', {
      id: await idOf('ArtificialAssistant'),
      description: changed.interviewer,
    });
    await ask(app, 'experiment:patch:one', {
      id: prepared.id,
      modelInstructions: changed.experiment,
    });
    await ask(app, 'agent:human:participant:patch:one', {
      id: await idOf('HumanParticipant'),
      modelInstructions: changed.participant,
    });
    await reply(app, 'It still is.');

    const turns = conversation(CUE, ['It was quiet.', 'It still is.']);
    const [first] = requestsFor(Object.values(PLAIN), turns);
    const [, second] = requestsFor(Object.values(changed), turns);
    expect(app.model.chats.map(({ body }) => body)).toEqual([first, second]);
    // the record of each Question says which prompts led to it
    const [{ messages }] = await storedExchanges(app);
    for (const [n, prompts] of [
      [2, PLAIN],
      [4, changed],
    ] as const) {
      expect(messages[n].generation?.layers).toEqual(
        Object.entries(prompts).map(([layer, content]) => ({ layer, content })),
      );
    }
  },
);
