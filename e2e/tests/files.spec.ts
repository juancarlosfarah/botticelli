// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import Ajv from 'ajv';
import fs from 'fs';
import path from 'path';

import schema from '../../docs/schema/botticelli-experiment-1.schema.json';
import type { App } from '../app/app';
import { type HeldInteraction, holdInteraction } from '../app/interview';
import { ask, prepare } from '../app/prepare';
import {
  API_KEY,
  RESEARCHER,
  exportExperiment,
  goTo,
  signIn,
} from '../app/screens';
import { expect, test } from '../app/test';
import {
  configurationInDatabase,
  configurationInFile,
} from '../checks/configuration';
import { expectSession } from '../checks/interview';
import { sessionsInDatabase, sessionsInFile } from '../checks/sessions';
import {
  experimentFile,
  oneInteraction,
  shortInterview,
} from '../experiments/plan';
import { covers, expectCase } from '../matrix/matrix';
import { STUDY_PERSONAS } from '../personas/personas';

/** Experiment files: what goes in, what comes out, and what is refused. */
const EVERY_SETTING = path.resolve(
  __dirname,
  '../experiments/every-setting.botticelli.json',
);

type Content = Record<string, unknown>;
const read = (file: string): Content =>
  JSON.parse(fs.readFileSync(file, 'utf8'));

type Imported = {
  ok: boolean;
  canceled?: boolean;
  experiment: { id: string; name: string };
  notices: string[];
  error?: string;
  errors?: string[];
};

/** Imports a file as the button does, and returns what the app answers. */
async function importFile(
  app: App,
  file: string,
  content?: string | Content,
): Promise<Imported> {
  if (content !== undefined) {
    fs.writeFileSync(
      file,
      typeof content === 'string' ? content : JSON.stringify(content),
    );
  }
  await app.answerDialog(file);
  return (await app.request<Imported>('experiment:import', {
    email: RESEARCHER,
  })) as Imported;
}

/** Asks for a file with the given options, and returns its path. */
async function exportFile(
  app: App,
  id: string,
  name: string,
  options: Record<string, boolean> = {},
): Promise<string> {
  const file = app.file(name);
  await app.answerDialog(file);
  await ask(app, 'experiment:export', { id, ...options });
  return file;
}

const matchesSchema = new Ajv({ allErrors: true, extendRefs: true }).compile(
  schema,
);
function expectSchema(file: string): void {
  matchesSchema(read(file));
  expect(matchesSchema.errors ?? []).toEqual([]);
}

/**
 * The file without what differs in each copy: ids, the time, and the order of
 * criteria, which means nothing and follows from their ids.
 */
const withoutIds = (file: string): Content =>
  JSON.parse(
    JSON.stringify(read(file), (key, value) => {
      if (key === 'id' || key === 'exportedAt') return undefined;
      if (key !== 'criteria') return value;
      const nameOf = (item: string | { key: string }): string =>
        typeof item === 'string' ? item : item.key;
      return [...value].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    }),
  );

// ------------------------------------------------------------------- imports

test(
  'an import stores every setting of the file, in components of its own',
  {
    annotation: covers(
      'paper/m13/normal',
      'files/import/normal',
      'files/import/twice',
      'files/export/configuration',
      'files/export/again',
    ),
  },
  async ({ sharedApp: app }) => {
    const first = await importFile(app, EVERY_SETTING);
    const second = await importFile(app, EVERY_SETTING);
    expect(first).toMatchObject({ ok: true, notices: [] });
    const expected = configurationInFile(EVERY_SETTING);
    for (const { experiment } of [first, second]) {
      expect(
        await configurationInDatabase(app.database, experiment.id),
      ).toEqual(expected);
    }

    const files = [
      await exportFile(app, first.experiment.id, 'first.json'),
      await exportFile(app, second.experiment.id, 'second.json'),
    ];
    for (const file of files) {
      expectSchema(file);
      expect(configurationInFile(file)).toEqual(expected);
      expect(read(file)).not.toHaveProperty('sessions');
      expect(read(file)).not.toHaveProperty('participants');
      expect(fs.readFileSync(file, 'utf8')).not.toContain(RESEARCHER);
    }
    expect(withoutIds(files[0])).toEqual(withoutIds(files[1]));

    // no component belongs to both
    const ids = files.map((file) =>
      [...fs.readFileSync(file, 'utf8').matchAll(/"id": "([^"]+)"/g)].map(
        ([, id]) => id,
      ),
    );
    expect(ids[0]).toHaveLength(1 + 3 + 1 + 2 + 4 + 2);
    expect(ids[0].filter((id) => ids[1].includes(id))).toEqual([]);

    // and what comes out goes in again
    const third = await importFile(app, files[0]);
    const file = await exportFile(app, third.experiment.id, 'third.json');
    expect(withoutIds(file)).toEqual(withoutIds(files[0]));
  },
);

test(
  'a file written by hand needs no more than names and keys',
  { annotation: covers('files/import/by-hand') },
  async ({ sharedApp: app }) => {
    const file = app.file('by-hand.json');
    const { experiment } = await importFile(app, file, {
      format: 'botticelli-experiment',
      schemaVersion: 1,
      experiment: { name: 'By hand', interactions: ['a'] },
      exchanges: [{ key: 'b', name: 'B', unknown: 'something else' }],
      interactions: [{ key: 'a', name: 'A', exchanges: ['b'] }],
    });
    const stored = await configurationInDatabase(app.database, experiment.id);
    expect(stored).toEqual(configurationInFile(file));
    expect(stored.interactions[0].exchanges[0]).toMatchObject({
      inputType: 'text',
      replies: 0,
      interviewer: null,
    });
  },
);

test(
  'the same Exchange or Interaction can come twice',
  { annotation: covers('files/import/repeated') },
  async ({ sharedApp: app }) => {
    const content = experimentFile(
      oneInteraction({ name: 'One' }, { name: 'Two' }),
    );
    (content.interactions as Content[])[0].exchanges = [
      'exchange-1-1',
      'exchange-1-2',
      'exchange-1-1',
    ];
    (content.experiment as Content).interactions = [
      'interaction-1',
      'interaction-1',
    ];
    const file = app.file('repeated.json');
    const { experiment } = await importFile(app, file, content);
    const stored = await configurationInDatabase(app.database, experiment.id);
    expect(stored).toEqual(configurationInFile(file));
    expect(
      stored.interactions.map(({ exchanges }) =>
        exchanges.map(({ name }) => name),
      ),
    ).toEqual([
      ['One', 'Two', 'One'],
      ['One', 'Two', 'One'],
    ]);
  },
);

test(
  'a file that begins with a byte order mark is imported like any other',
  { annotation: covers('files/import/byte-order-mark') },
  async ({ sharedApp: app }) => {
    const text = `\uFEFF${JSON.stringify(experimentFile(oneInteraction({})))}`;
    const answer = await importFile(app, app.file('bom.json'), text);
    await expectCase('files/import/byte-order-mark', () =>
      expect(answer).toMatchObject({ ok: true }),
    );
  },
);

test(
  'an import that fails halfway leaves nothing behind',
  { annotation: covers('files/import/all-or-nothing') },
  async ({ app }) => {
    // the Experiment itself is stored last
    await app.database.change(
      `CREATE TRIGGER full BEFORE INSERT ON experiment
         BEGIN SELECT RAISE(ABORT, 'no space left'); END`,
    );
    const before = await app.database.everything();
    const answer = await importFile(app, EVERY_SETTING);
    expect(answer).toMatchObject({
      ok: false,
      error: expect.stringContaining('no space left'),
    });
    expect(await app.database.everything()).toEqual(before);
  },
);

test(
  'an import takes no participants and conversations, and says so',
  { annotation: covers('files/import/notices') },
  async ({ sharedApp: app }) => {
    const content = experimentFile(oneInteraction({}));
    const participants = ['one', 'two'].map((key) => ({
      key,
      kind: 'human',
      name: `Robin ${key}`,
    }));
    const file = app.file('participants.json');
    const agents = (): Promise<unknown[]> =>
      app.database.all(`SELECT id FROM agent WHERE name LIKE 'Robin %'`);
    const before = await agents();

    const listed = await importFile(app, file, { ...content, participants });
    expect(listed.notices).toEqual([
      'Only the configuration was imported, not the 2 participants listed in this file.',
    ]);
    const held = await importFile(app, file, {
      ...content,
      participants,
      sessions: [{ participant: 'two', interactions: [] }],
    });
    expect(held.notices).toEqual([
      'Only the configuration was imported, not the conversations of the 1 participant in this file.',
    ]);
    expect(await agents()).toEqual(before);
    expect(
      await app.database.all(
        'SELECT id FROM interaction WHERE experimentId IN (?, ?)',
        listed.experiment.id,
        held.experiment.id,
      ),
    ).toEqual([]);
  },
);

// ------------------------------------------------------------- invalid files

/** Changes in a valid file, and what the app should say about each. */
type Change = (content: Record<string, never>) => unknown;
const at =
  (list: string, change: Content, index = 0): Change =>
  (content) =>
    Object.assign((content[list] as Content[])[index], change);
const model = (change: Content): Change =>
  at('interviewers', {
    model: { provider: 'openai', model: 'simulated-large', ...change },
  });
const triggers = (change: Content): Change =>
  at('exchanges', { triggers: change });

const BROKEN: [Change, ...string[]][] = [
  [
    at('interviewers', { key: 'with spaces' }),
    'interviewers[0].key: must be a short name of letters, digits, ".", "_" or "-"',
    'exchanges[0].interviewer: must be the key of one of the interviewers',
    'exchanges[1].interviewer: must be the key of one of the interviewers',
  ],
  [
    at('exchanges', { key: 'exchange-1-1' }, 1),
    'exchanges[1].key: "exchange-1-1" is used twice',
    'interactions[0].exchanges[1]: must be the key of one of the exchanges',
  ],
  [
    at('interactions', { exchanges: ['nothing', 7] }),
    'interactions[0].exchanges[0]: must be the key of one of the exchanges',
    'interactions[0].exchanges[1]: must be the key of one of the exchanges',
  ],
  [
    at('interactions', { exchanges: 'exchange-1-1' }),
    'interactions[0].exchanges: must be an array',
  ],
  [
    at('criteria', { evaluator: 'nobody', criterion: ' ' }),
    'criteria[0].criterion: must not be empty',
    'criteria[0].evaluator: must be the key of one of the evaluators',
  ],
  [
    ({ experiment }): unknown => Object.assign(experiment, { name: undefined }),
    'experiment.name: is required',
  ],
  [
    ({ experiment }): unknown => Object.assign(experiment, { prompt: ['a'] }),
    'experiment.prompt: must be a string',
  ],
  [
    ({ experiment }): unknown =>
      Object.assign(experiment, { interactions: ['nothing'] }),
    'experiment.interactions[0]: must be the key of one of the interactions',
  ],
  [
    at('exchanges', { name: null, inputType: 'video' }),
    'exchanges[0].inputType: must be one of text, voice, scale',
    'exchanges[0].name: is required',
  ],
  [
    at('exchanges', { replyLimit: -1, triggers: 'soon' }),
    'exchanges[0].triggers: must be an object',
    'exchanges[0].replyLimit: must be a whole number, 0 or more',
  ],
  [
    triggers({ replies: 1.5, seconds: '60', criteria: ['nothing'] }),
    'exchanges[0].triggers.replies: must be a whole number, 0 or more',
    'exchanges[0].triggers.seconds: must be a whole number, 0 or more',
    'exchanges[0].triggers.criteria[0]: must be the key of one of the criteria',
  ],
  [
    model({ provider: 'somebody' }),
    'interviewers[0].model.provider: must be "openai", "anthropic", "google" or "openai-compatible"',
  ],
  [model({ model: '' }), 'interviewers[0].model.model: must be a model ID'],
  [
    model({ parameters: { temperature: 2.1, topP: -0.1, maxTokens: 0 } }),
    'interviewers[0].model.parameters.temperature: must be a number from 0 to 2',
    'interviewers[0].model.parameters.topP: must be a number from 0 to 1',
    'interviewers[0].model.parameters.maxTokens: must be a whole number from 1',
  ],
  [
    model({ baseUrl: 'https://example.org/v1' }),
    'interviewers[0].model.baseUrl: is only used with "openai-compatible"',
  ],
  [
    model({ provider: 'openai-compatible', baseUrl: 'ftp://example.org' }),
    'interviewers[0].model.baseUrl: The base URL must start with http:// or https://.',
  ],
  [
    model({
      provider: 'openai-compatible',
      baseUrl: 'https://a:b@example.org',
    }),
    'interviewers[0].model.baseUrl: The base URL must not contain a user name or password',
  ],
  [
    (content): unknown => Object.assign(content, { evaluators: {} }),
    '$.evaluators: must be an array',
    'criteria[0].evaluator: must be the key of one of the evaluators',
  ],
  [
    (content): unknown =>
      Object.assign(content, {
        participants: [{ key: 'P01', kind: 'robot' }],
        sessions: [{ participant: 'P02', interactions: {} }, null],
      }),
    'participants[0].kind: must be "human" or "artificial"',
    'sessions[0].participant: must be the key of one of the participants',
    'sessions[0].interactions: must be an array',
    'sessions[1]: must be an object',
  ],
];

const valid = (): Record<string, never> =>
  JSON.parse(
    JSON.stringify(
      experimentFile(
        oneInteraction({ criteria: [{ criterion: 'It is over.' }] }, {}),
      ),
    ),
  );

test(
  'a file with mistakes is refused as a whole, with every mistake named',
  { annotation: covers('files/import/mistakes') },
  async ({ sharedApp: app }) => {
    const file = app.file('mistakes.json');
    const before = await app.database.everything();
    for (const [change, ...expected] of BROKEN) {
      const content = valid();
      change(content);
      const answer = await importFile(app, file, content);
      expect(answer.error).toBe('This file cannot be imported.');
      expect(answer.errors).toEqual(
        expected.map((text) => expect.stringContaining(text)),
      );
    }
    expect(await app.database.everything()).toEqual(before);

    // the first fifty are enough
    const exchanges = Array.from({ length: 60 }, () => ({ key: '?' }));
    const answer = await importFile(app, file, { ...valid(), exchanges });
    expect(answer.errors).toHaveLength(50);
  },
);

test(
  'a file that is something else is refused, with the reason',
  {
    annotation: covers(
      'files/import/something-else',
      'files/import/newer-version',
      'files/import/too-large',
      'files/import/missing',
    ),
  },
  async ({ sharedApp: app }) => {
    const before = await app.database.everything();
    const file = app.file('something-else.json');
    const newer = { ...valid(), schemaVersion: 2, anything: 'new' };
    for (const [content, reason] of [
      ['', 'The file is not valid JSON.'],
      ['{"format": "botticelli-exp', 'The file is not valid JSON.'],
      ['[]', 'The file does not contain a JSON object.'],
      ['null', 'The file does not contain a JSON object.'],
      ['{}', 'This is not a Botticelli experiment file'],
      [{ ...valid(), format: 'other' }, 'This is not a Botticelli experiment'],
      [{ ...valid(), schemaVersion: '1' }, 'schemaVersion: must be a whole'],
      [{ ...valid(), schemaVersion: 0 }, 'schemaVersion: must be a whole'],
      [newer, 'This file uses version 2 of the format, but this version of'],
    ] as [string | Content, string][]) {
      const answer = await importFile(app, file, content);
      expect(answer).toMatchObject({
        ok: false,
        errors: [expect.stringContaining(reason)],
      });
    }

    // 200 MB are the most, and this takes no space on most disks
    fs.truncateSync(file, 200 * 1024 * 1024 + 1);
    expect(await importFile(app, file)).toEqual({
      ok: false,
      error: 'This file is too large to be an experiment file.',
    });
    fs.rmSync(file);
    expect(await importFile(app, file)).toMatchObject({
      ok: false,
      error: expect.stringContaining('ENOENT'),
    });
    expect(await app.database.everything()).toEqual(before);
    // a file that is not there is an error for the log, but not one that
    // nothing has caught
    expect(await app.takeErrors()).toEqual([]);
  },
);

test(
  'the Experiments page shows what an import left out, or why it was refused',
  {
    annotation: covers(
      'files/import/screen',
      'files/import/canceled',
      'files/example/unknown',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    await signIn(app);
    await goTo(app, '/experiments');
    const start = page.getByRole('button', { name: 'Import…' });

    // without an answer from the test, the dialog is canceled
    await start.click();
    await expect.poll(() => app.noted().dialogs).toHaveLength(1);
    expect(app.noted().dialogs[0]).toMatchObject({
      kind: 'open',
      options: { filters: [{ extensions: ['json'] }] },
    });
    await expect(start).toBeEnabled();
    await expect(page.getByRole('alert')).toBeHidden();

    const file = app.file('for-the-screen.json');
    const content = valid();
    at('exchanges', { name: null, inputType: 'video' })(content);
    fs.writeFileSync(file, JSON.stringify(content));
    await app.answerDialog(file);
    await start.click();
    await expect(page.getByRole('alert')).toContainText(
      'This file cannot be imported.',
    );
    await expect(page.getByRole('alert').getByRole('listitem')).toHaveText([
      'exchanges[0].inputType: must be one of text, voice, scale',
      'exchanges[0].name: is required',
    ]);

    fs.writeFileSync(
      file,
      JSON.stringify({
        ...valid(),
        participants: [{ key: 'P01', kind: 'human' }],
      }),
    );
    await app.answerDialog(file);
    await start.click();
    await expect(
      page.getByRole('heading', { name: 'Experiment' }),
    ).toBeVisible();
    await expect(page.getByRole('alert')).toContainText(
      /Experiment imported\..*not the 1 participant listed in this file\..*Add participants below/s,
    );

    const unknown = await app.request('experiment:example:load', {
      email: RESEARCHER,
      example: 'something-else',
    });
    expect(unknown).toEqual({ ok: false, error: 'Unknown example.' });
  },
);

// ------------------------------------------------------------------- exports

test(
  'an export holds the configuration only, unless more is asked for',
  {
    annotation: covers(
      'files/export/screen',
      'files/export/canceled',
      'files/export/failed',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    const { id } = await prepare(app, {
      ...shortInterview(),
      name: 'Spaziergang – Zürich, Teil 2!',
    });
    await page.getByRole('button', { name: 'Export…' }).click();
    const dialog = page.getByRole('dialog');
    const save = dialog.getByRole('button', { name: 'Export…' });
    for (const [name, checked] of [
      ["Include participants' conversations", false],
      ['Include keystroke timings', false],
      ['Replace participant names with codes', false],
    ] as const) {
      expect(await dialog.getByLabel(name).isChecked(), name).toBe(checked);
    }
    const start = app.noted().dialogs.length;

    // canceled: nothing is said and nothing is saved
    await save.click();
    await expect.poll(() => app.noted().dialogs).toHaveLength(start + 1);
    const { kind, options } = app.noted().dialogs[start];
    expect(kind).toBe('save');
    expect(path.basename(String(options.defaultPath))).toBe(
      'spaziergang-zurich-teil-2.botticelli.json',
    );
    await expect(save).toBeEnabled();
    await expect(dialog.getByRole('alert')).toBeHidden();

    // a folder that does not exist
    await app.answerDialog(app.file(path.join('nowhere', 'export.json')));
    await save.click();
    await expect(dialog.getByRole('alert')).toContainText('ENOENT');

    const file = app.file('export.json');
    await app.answerDialog(file);
    await save.click();
    await expect(dialog.getByRole('alert')).toHaveText('Saved export.json.');
    expectSchema(file);
    expect(configurationInFile(file)).toEqual(
      await configurationInDatabase(app.database, id),
    );
    expect(read(file)).not.toHaveProperty('sessions');
    expect(read(file)).not.toHaveProperty('participants');

    // with conversations, names become codes unless the researcher says no
    await dialog.getByLabel("Include participants' conversations").check();
    await expect(
      dialog.getByLabel('Replace participant names with codes'),
    ).toBeChecked();
    await expect(
      dialog.getByLabel('Include keystroke timings'),
    ).not.toBeChecked();
    await expect(
      dialog.getByText('Check the file before you share it.'),
    ).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  },
);

test(
  'an export with codes names nobody, and leaves out what it is told to leave out',
  {
    annotation: covers(
      'files/export/codes',
      'files/export/no-key-times',
      'files/export/no-secrets',
      'files/export/changes',
      'files/export/schema',
    ),
  },
  async ({ app }) => {
    test.setTimeout(3 * 60_000);
    const [persona] = STUDY_PERSONAS;
    const people = [
      { name: 'Robin Example', prompt: 'One has walked slowly.' },
      { name: 'Kim Example', prompt: 'One has run.' },
    ];
    const { id, protocol, participants } = await prepare(
      app,
      shortInterview(),
      people,
    );
    await app.database.change(
      `UPDATE agent SET description = 'Met at the harbour.' WHERE name LIKE '% Example'`,
    );
    const held: HeldInteraction[] = [];
    for (const participant of participants) {
      const [interaction] = protocol.interactions;
      held.push(await holdInteraction(app, persona, participant, interaction));
    }

    const file = app.file('codes.json');
    await exportExperiment(app, file, {
      keystrokes: false,
      pseudonymize: true,
    });
    expectSchema(file);
    const text = fs.readFileSync(file, 'utf8');
    const agents = await app.database.all<{ id: string }>(
      `SELECT id FROM agent WHERE name LIKE '% Example'`,
    );
    for (const secret of [
      'Robin',
      'Kim',
      'harbour',
      ...agents.map((agent) => agent.id),
      RESEARCHER,
      API_KEY,
      'keystrokes',
      'timeOrigin',
    ]) {
      expect(text, secret).not.toContain(secret);
    }

    // the rest is there, each conversation under its own code
    const sessions = sessionsInFile(file);
    expect(sessions.map(({ participant }) => participant)).toEqual([
      'P01',
      'P02',
    ]);
    const { participants: listed } = read(file) as unknown as {
      participants: { name: string; prompt: string }[];
    };
    for (const session of sessions) {
      const prompt = listed.find(({ name }) => name === session.participant)
        ?.prompt;
      const n = people.findIndex((one) => one.prompt === prompt);
      const withoutKeys = held[n].exchanges.map(({ exchange, sent }) => ({
        exchange,
        sent: sent.map((item) => ({ ...item, planned: [], keys: [] })),
      }));
      expectSession(
        protocol,
        { name: session.participant, prompt },
        [{ ...held[n], exchanges: withoutKeys }],
        session,
      );
    }

    // what was changed for one participant only is in the file as well
    const [{ id: changed }] = await app.database.all<{ id: string }>(
      `SELECT exchange.id FROM exchange
         JOIN interaction ON interaction.id = exchange.interactionId
        WHERE interaction.participantId = ? AND exchange."order" = 1`,
      agents[0].id,
    );
    await app.database.change(
      `UPDATE exchange SET cue = 'And then?', softLimit = 7 WHERE id = ?`,
      changed,
    );
    const again = await exportFile(app, id, 'again.json', { sessions: true });
    expectSchema(again);
    const { sessions: all } = read(again) as unknown as {
      sessions: { interactions: { exchanges: Content[] }[] }[];
    };
    const exchanges = all.flatMap(({ interactions }) =>
      interactions.flatMap((interaction) => interaction.exchanges),
    );
    expect(exchanges.filter(({ changes }) => changes)).toEqual([
      expect.objectContaining({
        id: changed,
        changes: { cue: 'And then?', triggers: { replies: 7 } },
      }),
    ]);
    // this one names the participants, as nothing else was asked for
    expect(sessionsInFile(again).map(({ participant }) => participant)).toEqual(
      expect.arrayContaining(['Robin Example', 'Kim Example']),
    );
    expect(await sessionsInDatabase(app.database)).toHaveLength(2);
  },
);
