// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';

import { App, makeTestFolder } from '../app/app';
import { chat, doneButton, rate, reply } from '../app/chat';
import { type EarlierVersion, type Row, writeDatabase } from '../app/database';
import { earlier, idOf, on } from '../app/earlier';
import { field, listRow, main, save, shown } from '../app/pages';
import { ask, saveKeys } from '../app/prepare';
import { API_KEY, goTo, participantRow, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import { ENTITIES, everyEntity, rowsOf } from '../checks/entities';
import { expectedRequest } from '../checks/providers';
import {
  type StoredSession,
  sessionsInDatabase,
  sessionsInFile,
} from '../checks/sessions';
import { covers } from '../matrix/matrix';

/**
 * Databases of earlier versions. The app has no migrations: TypeORM changes
 * the tables when it opens them. The study's own data were recorded with the
 * version of July 2024, so these tests show that such data stay as they are.
 * The databases in `e2e/databases/` hold invented interviews.
 */

/** Every list, and the rows that it is of. */
const LISTS = {
  '/experiments': 'experiment',
  '/simulations': 'simulation',
  '/interactions': 'interaction',
  '/interactions/templates': 'interaction_template',
  '/exchanges': 'exchange',
  '/exchanges/templates': 'exchange_template',
  '/triggers': `trigger`,
  '/agents/artificial/assistants': `agent WHERE type = 'ArtificialAssistant'`,
  '/agents/artificial/evaluators': `agent WHERE type = 'ArtificialEvaluator'`,
  '/agents/artificial/participants': `agent
    WHERE type = 'ArtificialParticipant'`,
  '/agents/human/assistants': `agent WHERE type = 'HumanAssistant'`,
  '/agents/human/participants': `agent WHERE type = 'HumanParticipant'`,
};
const EXPERIMENT = idOf(41);
const KIM = idOf(4);
const HALFWAY = idOf(200);

/** What the columns that did not exist yet hold after the upgrade. */
const SINCE_JUNE_2025 = {
  agent: {
    modelInstructions: '',
    provider: null,
    model: null,
    parameters: null,
    baseUrl: null,
  },
  event: { timeOrigin: null },
  exchange: { timeLimit: 0, completedBy: null },
  exchange_template: { timeLimit: 0 },
  experiment: { modelInstructions: '' },
  message: { generation: null },
  setting: { defaultModel: null },
};
const NOBODYS = { email: '' };
const VERSIONS: Record<
  EarlierVersion,
  {
    commit: string;
    added: Record<string, Row>;
    removed: Record<string, string[]>;
  }
> = {
  'july-2024': {
    commit: '3225592',
    added: {
      ...SINCE_JUNE_2025,
      agent: { ...SINCE_JUNE_2025.agent, ...NOBODYS },
      exchange: { ...SINCE_JUNE_2025.exchange, ...NOBODYS },
      exchange_template: { ...SINCE_JUNE_2025.exchange_template, ...NOBODYS },
      experiment: { ...SINCE_JUNE_2025.experiment, ...NOBODYS },
      interaction: NOBODYS,
      interaction_template: NOBODYS,
      simulation: NOBODYS,
      trigger: NOBODYS,
    },
    removed: {},
  },
  'june-2025': {
    commit: '9b33268',
    added: SINCE_JUNE_2025,
    removed: { setting: ['modelProvider', 'model', 'apiKey'] },
  },
};
const OLD_KEY = 'sk-e2e-left-by-an-earlier-version';

/** The rows in an order of their own: a new table may have another one. */
const sorted = (rows: Row[]): Row[] =>
  [...rows].sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));

for (const [name, { added, removed }] of Object.entries(VERSIONS)) {
  const version = name as EarlierVersion;
  test(
    `a database of ${version} keeps every row and value`,
    {
      annotation: covers(
        `storage/upgrade/${version}`,
        'storage/upgrade/second-start',
        ...(version === 'june-2025' ? everyEntity('upgraded') : []),
      ),
    },
    async () => {
      const { content, rows } = await earlier(version);
      if (version === 'june-2025') {
        for (const id of Object.keys(ENTITIES)) {
          expect(rowsOf(rows, id), id).not.toEqual([]);
        }
      }
      const app = await App.start({ userData: { 'database.sqlite': content } });
      try {
        const upgraded = await app.database.everything();
        for (const [table, before] of Object.entries(rows)) {
          const expected = before.map((row) => ({
            ...Object.fromEntries(
              Object.entries(row).filter(
                ([column]) => !removed[table]?.includes(column),
              ),
            ),
            ...added[table],
          }));
          // compared as objects, whatever the order of the columns
          expect(
            sorted(upgraded[table].map((row) => sortColumns(row))),
            table,
          ).toEqual(sorted(expected.map((row) => sortColumns(row))));
        }
        await app.close();
        await app.open();
        expect(await app.database.everything()).toEqual(upgraded);
        expect(await app.takeErrors()).toEqual([]);
      } finally {
        await app.dispose();
      }
    },
  );
}

const sortColumns = (row: Row): Row =>
  Object.fromEntries(Object.entries(row).sort(([a], [b]) => (a < b ? -1 : 1)));

test.describe('on a database of June 2025', () => {
  test.use(on('june-2025'));

  test(
    'an API key of an earlier version is gone after the upgrade',
    { annotation: covers('storage/upgrade/old-key') },
    async ({ app }) => {
      const { content } = await earlier('june-2025');
      expect(content.includes(OLD_KEY), 'the key was there').toBe(true);
      // the interface kept a copy as well
      await app.page.evaluate((apiKey) => {
        const settings = {
          ids: ['1'],
          entities: {
            1: {
              id: '1',
              language: 'fr',
              modelProvider: 'OpenAI',
              model: 'gpt-4o-2024-11-20',
              apiKey,
            },
          },
        };
        localStorage.setItem(
          'persist:root',
          JSON.stringify({
            settings: JSON.stringify(settings),
            _persist: '{"version":-1,"rehydrated":true}',
          }),
        );
      }, OLD_KEY);
      await app.reload();
      const kept = (): Promise<string> =>
        app.page.evaluate(() => JSON.stringify({ ...localStorage }));
      await expect.poll(kept).not.toContain(OLD_KEY);
      expect(await kept()).toContain('fr');

      await app.close();
      const file = path.join(app.userData, 'database.sqlite');
      expect(fs.readFileSync(file).includes(OLD_KEY)).toBe(false);
      expect(app.log).not.toContain(OLD_KEY);
    },
  );
});

/** Who said what in the finished interview of these databases. */
const FINISHED = [
  [
    ['interviewer', 'What did you see on your walk?'],
    ['participant', 'a heron'],
    ['interviewer', 'Where was the heron?'],
    ['participant', 'by the reeds'],
    ['interviewer', 'What was it doing?'],
  ],
  [
    ['interviewer', 'What was the lake like?'],
    ['participant', 'cold and grey'],
    ['interviewer', 'What else was there?'],
    ['participant', 'two ducks'],
    ['interviewer', 'Were they alone?'],
  ],
  [
    ['interviewer', 'How strongly did you feel the wind?'],
    ['participant', '5'],
  ],
];

const conversations = ({ interactions }: StoredSession): string[][][] =>
  interactions[0].exchanges.map(({ messages }) =>
    messages.map(({ role, content }) => [role, content]),
  );

test.describe('on a database of July 2024', () => {
  test.use(on('july-2024'));

  test(
    'the page of an Interviewer from before providers could be chosen says what it uses',
    {
      annotation: covers(
        'screens/artificial-assistants-page/not-chosen',
        'screens/artificial-assistants-page/wrong-address',
      ),
    },
    async ({ app }) => {
      await signIn(app);
      const path = `/agents/artificial/assistants/${idOf(1)}`;
      const note =
        'Not chosen: uses OpenAI, as agents did before providers could be chosen.';
      await goTo(app, path);
      await expect(shown(app, 'Language model')).toHaveText(
        'OpenAI · gpt-4o-2024-11-20',
      );
      await expect(main(app)).toContainText(note);

      // nobody can store this, but a file can be damaged
      await app.database.change(
        `UPDATE agent SET provider = 'openai-compatible', model = 'any',
                baseUrl = 'nowhere' WHERE id = ?`,
        idOf(1),
      );
      await app.reload();
      await signIn(app);
      await goTo(app, `${path}/edit`);
      await expect(field(app, 'Base URL')).toHaveValue('nowhere');
      await save(app);
      await expect(main(app).getByRole('alert')).toContainText('base URL');
      await goTo(app, path);
      await expect(shown(app, 'Language model')).toHaveText(
        'OpenAI-compatible (nowhere) · any',
      );
      await expect(main(app)).not.toContainText(note);
    },
  );

  test(
    'an interview of an earlier version is shown and exported as it was',
    {
      annotation: covers(
        'storage/upgrade/old-interview',
        'files/export/key-times',
      ),
    },
    async ({ app }) => {
      const sessions = await sessionsInDatabase(app.database);
      expect(sessions.map(({ participant }) => participant)).toEqual([
        'Kim Example',
        'Robin Example',
      ]);
      const [, finished] = sessions;
      expect(conversations(finished)).toEqual(FINISHED);

      await test.step('in a file', async () => {
        const file = app.file('export.json');
        await app.answerDialog(file);
        await ask(app, 'experiment:export', {
          id: EXPERIMENT,
          sessions: true,
          keystrokes: true,
        });
        const exported = sessionsInFile(file).sort((a, b) =>
          a.participant.localeCompare(b.participant),
        );
        expect(exported).toEqual(sessions);
      });

      await test.step('on the screen', async () => {
        await signIn(app);
        await goTo(app, `/experiments/${EXPERIMENT}`);
        await expect(
          participantRow(app, 'Robin Example').getByRole('link', {
            name: 'View',
          }),
        ).toBeVisible();
        await goTo(app, `/exchanges/${idOf(101)}`);
        await expect(main(app).getByText('What was it doing?')).toBeVisible();
        const [first] = FINISHED;
        expect(await chat(app)).toEqual(
          first.map(([role, text]) => ({
            from: role === 'participant' ? 'You' : 'bot',
            text,
          })),
        );
      });
    },
  );

  test(
    'an interview that began before the upgrade can be finished after it',
    { annotation: covers('storage/upgrade/halfway') },
    async ({ app }) => {
      const before = await app.database.everything();
      await saveKeys(app);
      // agents of that version have no model of their own
      const model = { provider: 'openai', model: 'gpt-4o-2024-11-20' };
      app.model.answer = ({ body }): string =>
        JSON.stringify(body).includes('The participant names a bird.')
          ? 'Yes'
          : 'And where was it?';
      await goTo(
        app,
        `/experiments/${EXPERIMENT}/participants/${KIM}/interactions/${HALFWAY}`,
      );
      await expect
        .poll(() => chat(app))
        .toEqual([
          { from: 'bot', text: 'What was the lake like?' },
          { from: 'You', text: 'dark green' },
          { from: 'bot', text: 'Did you see any animals?' },
        ]);
      expect(await reply(app, 'an owl')).toBe('And where was it?');

      const question = app.model.calls.find(
        ({ answer }) => answer === 'And where was it?',
      );
      const { path: address, body } = expectedRequest(
        model,
        [
          'You are a friendly interviewer.',
          'Keep to the walk.',
          'Ask about the lake.',
        ],
        [
          { role: 'assistant', content: 'What was the lake like?' },
          { role: 'user', content: 'dark green' },
          { role: 'assistant', content: 'Did you see any animals?' },
          { role: 'user', content: 'an owl' },
        ],
        API_KEY,
      );
      expect(question).toMatchObject({ path: address, body });

      await doneButton(app).click();
      await expect(
        app.page.getByText('How strongly did you feel the wind?'),
      ).toBeVisible();
      await rate(app, 6);
      await doneButton(app).click();
      await expect(app.page.getByText('You have finished.')).toBeVisible();

      // it is marked as an interview of this version from here on
      const [{ interactions }] = await sessionsInDatabase(app.database);
      expect(interactions[0]).toMatchObject({ completed: true });
      expect(
        interactions[0].exchanges.map(({ completedBy }) => completedBy),
      ).toEqual([null, 'criterion', 'replies']);
      // and nothing that had been said before has changed
      const after = await app.database.everything();
      expect(after.message.slice(0, before.message.length)).toEqual(
        before.message,
      );
      expect(after.event.slice(0, before.event.length)).toEqual(before.event);
    },
  );

  test(
    'what was made before there were accounts is still listed',
    { annotation: covers('storage/upgrade/before-accounts') },
    async ({ app }) => {
      await signIn(app);
      for (const [path, sql] of Object.entries(LISTS)) {
        await goTo(app, path);
        const rows = await app.database.all(`SELECT name FROM ${sql}`);
        expect(rows).not.toEqual([]);
        for (const { name } of rows) {
          await expect(listRow(app, String(name))).not.toHaveCount(0);
        }
      }
    },
  );
});

test(
  'what an earlier version had deleted is erased',
  { annotation: covers('storage/upgrade/erased') },
  async () => {
    const file = path.join(makeTestFolder(), 'database.sqlite');
    const database = await writeDatabase(file, 'june-2025');
    await database.change(`DELETE FROM message WHERE content = 'by the reeds'`);
    const content = fs.readFileSync(file);
    const isReadable = (bytes: Buffer): boolean =>
      bytes.includes('by the reeds');
    expect(isReadable(content)).toBe(true);

    const app = await App.start({ userData: { 'database.sqlite': content } });
    try {
      await signIn(app);
      await app.close();
      const after = fs.readFileSync(path.join(app.userData, 'database.sqlite'));
      expect(isReadable(after)).toBe(false);
      expect(after.includes('What did you see on your walk?')).toBe(true);
    } finally {
      await app.dispose();
    }
  },
);

test(
  'what was in a table that a new version replaces is erased with it',
  { annotation: covers('storage/upgrade/replaced') },
  async () => {
    const file = path.join(makeTestFolder(), 'database.sqlite');
    const database = await writeDatabase(file, 'june-2025');
    await database.change(
      `UPDATE audio SET transcription = 'under the bridge'`,
    );
    // as if everything deleted before had been erased already
    await database.change('PRAGMA user_version = 1');
    const [{ id: audioId }] = await database.all('SELECT id FROM audio');
    const app = await App.start({
      userData: { 'database.sqlite': fs.readFileSync(file) },
    });
    try {
      const isReadable = (): boolean =>
        fs
          .readFileSync(path.join(app.userData, 'database.sqlite'))
          .includes('under the bridge');
      expect(isReadable()).toBe(true);
      await ask(app, 'audio:delete:one', { audioId });
      await app.close();
      expect(isReadable()).toBe(false);
    } finally {
      await app.dispose();
    }
  },
);

test(
  'the app says so if it cannot open its database',
  { annotation: covers('storage/failures/open') },
  async () => {
    const { exitCode, said, noted } = await App.refused({
      userData: { 'database.sqlite': 'This is not a database.' },
    });
    expect(said).toContain('SQLITE_NOTADB: file is not a database');
    expect(noted.dialogs).toHaveLength(1);
    const [{ kind, options }] = noted.dialogs;
    expect(kind).toBe('error');
    expect(options.content).toMatch(
      /file is not a database\s+Its database is .+user-data.database\.sqlite$/,
    );
    expect(exitCode).toBe(1);
  },
);

test(
  'the app says so if it cannot write where it keeps its data',
  { annotation: covers('storage/failures/read-only') },
  async () => {
    test.skip(
      process.platform === 'win32',
      'Windows has no such mode for a folder.',
    );
    const { exitCode, noted } = await App.refused({ readOnly: true });
    expect(noted.dialogs).toHaveLength(1);
    const [{ kind, options }] = noted.dialogs;
    expect(kind).toBe('error');
    expect(options.content).toMatch(
      /^Botticelli cannot write to the folder of its data\.\s+Its database is /,
    );
    expect(exitCode).toBe(1);
  },
);
