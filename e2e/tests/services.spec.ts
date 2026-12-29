// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';

import { REQUEST_CHANNELS } from '../../src/shared/ipc';
import { type App, MODEL_BYTES, PATIENCE_MS } from '../app/app';
import { make } from '../app/make';
import { ask } from '../app/prepare';
import { API_KEY, RESEARCHER } from '../app/screens';
import { expect, test } from '../app/test';
import {
  INSTALLS_UPDATES,
  asked,
  happens,
  pretendToUpdate,
  publish,
} from '../app/updates';
import {
  type Check,
  NOTHING,
  type Values,
  byQuery,
  channel,
  expectAsStored,
  expectChange,
  refuses,
  rowOf,
  running,
} from '../checks/channels';
import { shortInterview, writeExperiment } from '../experiments/plan';
import { covers } from '../matrix/matrix';

/**
 * The channels for everything around interviews: experiment files, keys,
 * settings, voice input, updates and the app's own preferences.
 */

// -------------------------------------------------------- experiment files

const NO_EMAIL = 'Sign in first.';

test(
  ...channel('experiment:export', {
    async normal(app) {
      const id = await make.experiment(app, 'Garden');
      const file = app.file(`${id}.json`);
      await app.answerDialog(file);
      expect(await expectChange(app, 'experiment:export', { id }, {})).toEqual({
        ok: true,
        canceled: false,
        fileName: `${id}.json`,
      });
      expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toMatchObject({
        format: 'botticelli-experiment',
        experiment: { name: 'Garden' },
      });
    },
    async canceled(app) {
      const id = await make.experiment(app, 'Garden');
      expect(await expectChange(app, 'experiment:export', { id }, {})).toEqual({
        ok: true,
        canceled: true,
      });
    },
    'no-parameters': refuses(
      'experiment:export',
      undefined,
      'No experiment to export.',
    ),
    'no-id': refuses('experiment:export', {}, 'No experiment to export.'),
    'unknown-id': refuses(
      'experiment:export',
      { id: NOTHING },
      'Experiment not found.',
    ),
  }),
);

test(
  ...channel('experiment:import', {
    async normal(app) {
      const file = app.file('walk.botticelli.json');
      writeExperiment(file, { ...shortInterview(), name: 'An imported walk' });
      await app.answerDialog(file);
      const reply = await ask<{ experiment: { id: string } }>(
        app,
        'experiment:import',
        { email: RESEARCHER },
      );
      expect(reply).toMatchObject({ ok: true, canceled: false });
      expect(await rowOf(app, 'experiment', reply.experiment.id)).toMatchObject(
        {
          name: 'An imported walk',
          email: RESEARCHER,
        },
      );
    },
    async canceled(app) {
      const params = { email: RESEARCHER };
      expect(await expectChange(app, 'experiment:import', params, {})).toEqual({
        ok: true,
        canceled: true,
      });
    },
    'no-parameters': refuses('experiment:import', undefined, NO_EMAIL),
    'no-email': refuses('experiment:import', {}, NO_EMAIL),
    'wrong-email': refuses('experiment:import', { email: 'nobody' }, NO_EMAIL),
  }),
);

const example = 'riph-case-study';
test(
  ...channel('experiment:example:load', {
    async normal(app) {
      const reply = await ask<{ experiment: { id: string } }>(
        app,
        'experiment:example:load',
        { email: RESEARCHER, example },
      );
      expect(await rowOf(app, 'experiment', reply.experiment.id)).toMatchObject(
        {
          email: RESEARCHER,
        },
      );
    },
    'no-parameters': refuses('experiment:example:load', undefined, NO_EMAIL),
    'no-email': refuses('experiment:example:load', { example }, NO_EMAIL),
    'no-example': refuses(
      'experiment:example:load',
      { email: RESEARCHER },
      'Unknown example.',
    ),
    'unknown-example': refuses(
      'experiment:example:load',
      { email: RESEARCHER, example: 'nothing' },
      'Unknown example.',
    ),
  }),
);

const add = 'experiment:participants:add';
const garden = async (app: App): Promise<string> =>
  make.experiment(app, 'Garden', {
    interactionTemplates: [
      await make.interactionTemplate(app, 'Visit', {
        exchangeTemplates: [await make.exchangeTemplate(app, 'Flowers')],
      }),
    ],
  });
const interactionsOf = (app: App, experiment: string): Promise<unknown[]> =>
  app.database.all(
    `SELECT participantId, name FROM interaction
      WHERE experimentId = ? ORDER BY participantId`,
    experiment,
  );

test(
  ...channel(add, {
    async normal(app) {
      const experimentId = await garden(app);
      const participants = [
        await make.participant(app, 'Robin'),
        await make.participant(app, 'Alex'),
      ];
      const params = { experimentId, participants, email: RESEARCHER };
      expect(await ask(app, add, params)).toEqual({ ok: true, added: 2 });
      expect(await interactionsOf(app, experimentId)).toEqual(
        [...participants]
          .sort()
          .map((participantId) => ({ participantId, name: 'Visit' })),
      );
    },
    async again(app) {
      const experimentId = await garden(app);
      const participants = [await make.participant(app, 'Robin')];
      const params = { experimentId, participants, email: RESEARCHER };
      await ask(app, add, params);
      expect(await expectChange(app, add, params, {})).toEqual({
        ok: true,
        added: 0,
      });
    },
    async twice(app) {
      const experimentId = await garden(app);
      const participantId = await make.participant(app, 'Robin');
      const reply = await ask(app, add, {
        experimentId,
        participants: [participantId, participantId],
        email: RESEARCHER,
      });
      expect(reply).toEqual({ ok: true, added: 1 });
      expect(await interactionsOf(app, experimentId)).toEqual([
        { participantId, name: 'Visit' },
      ]);
    },
    'no-parameters': refuses(add, undefined, NO_EMAIL),
    'no-email': refuses(
      add,
      { experimentId: NOTHING, participants: [NOTHING] },
      NO_EMAIL,
    ),
    'no-id': refuses(
      add,
      { participants: [NOTHING], email: RESEARCHER },
      'Choose the participants to add.',
    ),
    'no-participants': async (app) =>
      refuses(
        add,
        { experimentId: await garden(app), email: RESEARCHER },
        'Choose the participants to add.',
      )(app),
    'unknown-id': async (app) =>
      refuses(
        add,
        {
          experimentId: NOTHING,
          participants: [await make.participant(app, 'Robin')],
          email: RESEARCHER,
        },
        'Experiment not found.',
      )(app),
    // one who exists is not added either
    'unknown-participant': async (app) =>
      refuses(
        add,
        {
          experimentId: await garden(app),
          participants: [await make.participant(app, 'Robin'), NOTHING],
          email: RESEARCHER,
        },
        'Some participants were not found.',
      )(app),
  }),
);

// --------------------------------------------------------------------- keys

const UNKNOWN_PROVIDER = 'Unknown language model provider.';
const OWN_SERVER = 'https://models.example.org/v1';
type Status = {
  providers: { provider: string; baseUrl?: string; saved: boolean }[];
  secureStorageAvailable: boolean;
};
/** The providers with a saved key; for a server of one's own, its address. */
async function saved(app: App): Promise<string[]> {
  const { providers } = await ask<Status>(app, 'llm:providers:status', {});
  return providers
    .filter((entry) => entry.saved)
    .map(({ provider, baseUrl }) => baseUrl ?? provider)
    .sort();
}
/** Forgets every key, as the app is shared by several tests. */
async function forgetKeys(app: App): Promise<void> {
  const { providers } = await ask<Status>(app, 'llm:providers:status', {});
  for (const { provider, baseUrl } of providers) {
    await ask(app, 'llm:credential:delete', { provider, baseUrl });
  }
}
const credentials = (app: App): string => {
  const file = path.join(app.userData, 'credentials.json');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
};

test(
  ...channel('llm:providers:status', {
    async normal(app) {
      await forgetKeys(app);
      await ask(app, 'llm:credential:save', {
        provider: 'google',
        apiKey: API_KEY,
      });
      await ask(app, 'llm:credential:save', {
        provider: 'openai-compatible',
        baseUrl: OWN_SERVER,
        apiKey: API_KEY,
      });
      const status = await ask<Status>(app, 'llm:providers:status', undefined);
      expect(status.secureStorageAvailable).toBe(true);
      expect(
        status.providers.map((entry) => [
          entry.provider,
          entry.baseUrl,
          entry.saved,
        ]),
      ).toEqual([
        ['openai', undefined, false],
        ['anthropic', undefined, false],
        ['google', undefined, true],
        ['openai-compatible', expect.stringMatching(/^http:/), false],
        ['openai-compatible', OWN_SERVER, true],
      ]);
      expect(JSON.stringify(status)).not.toContain(API_KEY);
    },
  }),
);

test(
  ...channel('llm:credential:save', {
    async normal(app) {
      await forgetKeys(app);
      const params = { provider: 'anthropic', apiKey: ` ${API_KEY} ` };
      expect(
        await expectChange(app, 'llm:credential:save', params, {}),
      ).toEqual({
        ok: true,
      });
      expect(await saved(app)).toEqual(['anthropic']);
      // encrypted: neither the key nor the key in base64
      const stored = credentials(app);
      expect(stored).toContain('anthropic');
      expect(stored).not.toContain(API_KEY);
      expect(stored).not.toContain(Buffer.from(API_KEY).toString('base64'));
      // and it is the one that is used, without the spaces around it
      await ask(app, 'llm:connection:test', { provider: 'anthropic' });
      expect(app.model.calls[app.model.calls.length - 1].headers).toMatchObject(
        {
          'x-api-key': API_KEY,
        },
      );
    },
    async again(app) {
      await forgetKeys(app);
      for (const apiKey of ['sk-the-first', 'sk-the-second']) {
        await ask(app, 'llm:credential:save', { provider: 'openai', apiKey });
      }
      await ask(app, 'llm:connection:test', { provider: 'openai' });
      expect(app.model.calls[app.model.calls.length - 1].headers).toMatchObject(
        {
          authorization: 'Bearer sk-the-second',
        },
      );
      expect(await saved(app)).toEqual(['openai']);
    },
    'no-parameters': refuses(
      'llm:credential:save',
      undefined,
      UNKNOWN_PROVIDER,
    ),
    'unknown-provider': refuses(
      'llm:credential:save',
      { provider: 'nobody', apiKey: API_KEY },
      UNKNOWN_PROVIDER,
    ),
    'no-key': refuses(
      'llm:credential:save',
      { provider: 'openai' },
      'Enter an API key.',
    ),
    'blank-key': refuses(
      'llm:credential:save',
      { provider: 'openai', apiKey: '  ' },
      'Enter an API key.',
    ),
    'wrong-address': refuses(
      'llm:credential:save',
      {
        provider: 'openai-compatible',
        baseUrl: 'ftp://models.example.org',
        apiKey: API_KEY,
      },
      'The base URL must start with http:// or https://.',
    ),
  }),
);

test(
  ...channel('llm:credential:delete', {
    async normal(app) {
      await forgetKeys(app);
      for (const provider of ['openai', 'anthropic']) {
        const params = { provider, apiKey: API_KEY };
        await ask(app, 'llm:credential:save', params);
      }
      const params = { provider: 'openai' };
      expect(await ask(app, 'llm:credential:delete', params)).toEqual({
        ok: true,
      });
      expect(await saved(app)).toEqual(['anthropic']);
      expect(credentials(app)).not.toContain('openai');
    },
    async 'no-key'(app) {
      await forgetKeys(app);
      const params = { provider: 'openai' };
      expect(await ask(app, 'llm:credential:delete', params)).toEqual({
        ok: true,
      });
    },
    'no-parameters': refuses(
      'llm:credential:delete',
      undefined,
      UNKNOWN_PROVIDER,
    ),
    'unknown-provider': refuses(
      'llm:credential:delete',
      { provider: 'nobody' },
      UNKNOWN_PROVIDER,
    ),
  }),
);

test(
  ...channel('llm:connection:test', {
    async normal(app) {
      await forgetKeys(app);
      const params = { provider: 'openai', apiKey: 'sk-about-to-be-saved' };
      expect(
        await expectChange(app, 'llm:connection:test', params, {}),
      ).toEqual({
        ok: true,
        models: app.model.models,
      });
      expect(app.model.calls[app.model.calls.length - 1].headers).toMatchObject(
        {
          authorization: 'Bearer sk-about-to-be-saved',
        },
      );
      // it is not saved yet
      expect(await saved(app)).toEqual([]);
    },
    async refused(app) {
      app.model.next({
        status: 401,
        message: 'Wrong key: sk-wrong-0123456789',
      });
      await refuses(
        'llm:connection:test',
        { provider: 'openai', apiKey: 'sk-wrong-0123456789' },
        /401.*Wrong key: \[redacted\]/,
      )(app);
    },
    async 'no-key'(app) {
      await forgetKeys(app);
      const { length } = app.model.calls;
      await refuses('llm:connection:test', { provider: 'openai' }, /key/i)(app);
      expect(app.model.calls).toHaveLength(length);
    },
    'no-parameters': refuses(
      'llm:connection:test',
      undefined,
      UNKNOWN_PROVIDER,
    ),
    'unknown-provider': refuses(
      'llm:connection:test',
      { provider: 'nobody', apiKey: API_KEY },
      UNKNOWN_PROVIDER,
    ),
  }),
);

// ----------------------------------------------------------------- settings

const model = {
  provider: 'openai-compatible',
  model: 'simulated-small',
  parameters: { temperature: 0.3, topP: 0.9, maxTokens: 300 },
  baseUrl: 'http://localhost:1234/v1',
};
let researchers = 0;
/** A researcher without any settings yet. */
const newcomer = (): string => {
  researchers += 1;
  return `newcomer-${researchers}@example.org`;
};
const settingsOf = (app: App, email: string): Promise<Values[]> =>
  app.database.all('SELECT * FROM setting WHERE email = ?', email);

test(
  ...channel('setting:get:one', {
    async normal(app) {
      const email = newcomer();
      await ask(app, 'setting:patch:one', {
        email: newcomer(),
        language: 'fr',
      });
      await ask(app, 'setting:patch:one', { email, defaultModel: model });
      const [{ id }] = await settingsOf(app, email);
      const reply = await ask<Values>(
        app,
        'setting:get:one',
        byQuery(String(id)),
      );
      expect(reply.id).toBe(id);
      expectAsStored(reply, await rowOf(app, 'setting', String(id)));
    },
    'no-parameters': refuses('setting:get:one'),
    'no-id': refuses('setting:get:one', byQuery()),
    'unknown-id': refuses('setting:get:one', byQuery(NOTHING)),
  }),
);

test(
  ...channel('setting:get:many', {
    async normal(app) {
      const email = newcomer();
      await ask(app, 'setting:patch:one', {
        email: newcomer(),
        language: 'fr',
      });
      await ask(app, 'setting:patch:one', { email, defaultModel: model });
      const { settings } = await ask<{ settings: Values[] }>(
        app,
        'setting:get:many',
        { email },
      );
      expect(settings).toHaveLength(1);
      const [setting] = settings;
      expectAsStored(setting, await rowOf(app, 'setting', String(setting.id)));
      expect(setting).toMatchObject({ email, defaultModel: model });
    },
    async nothing(app) {
      const params = { email: newcomer() };
      expect(await expectChange(app, 'setting:get:many', params, {})).toEqual({
        settings: [],
      });
    },
    'no-parameters': refuses('setting:get:many'),
    'no-email': refuses('setting:get:many', {}),
  }),
);

test(
  ...channel('setting:patch:one', {
    async normal(app) {
      const email = newcomer();
      // the first change makes them
      await ask(app, 'setting:patch:one', { email, language: 'fr' });
      const [{ id }] = await settingsOf(app, email);
      // the next ones change only what they name
      const reply = await expectChange(
        app,
        'setting:patch:one',
        { email, defaultModel: model },
        {
          setting: { [String(id)]: { defaultModel: JSON.stringify(model) } },
        },
      );
      expect(reply).toMatchObject({
        email,
        language: 'fr',
        defaultModel: model,
      });
    },
    async reset(app) {
      const email = newcomer();
      const params = { email, language: 'fr', defaultModel: model };
      await ask(app, 'setting:patch:one', params);
      await ask(app, 'setting:patch:one', { email, defaultModel: null });
      expect(await settingsOf(app, email)).toMatchObject([
        { language: 'fr', defaultModel: null },
      ]);
    },
    async 'wrong-address'(app) {
      const defaultModel = { ...model, baseUrl: 'ftp://models.example.org' };
      const params = { email: newcomer(), defaultModel };
      expect(await expectChange(app, 'setting:patch:one', params, {})).toEqual({
        error: 'The base URL must start with http:// or https://.',
      });
    },
    'no-parameters': refuses('setting:patch:one'),
    'no-email': refuses('setting:patch:one', { language: 'fr' }),
    'wrong-email': refuses('setting:patch:one', {
      language: 'fr',
      email: 'nobody',
    }),
  }),
);

test(
  ...channel('preferences:set', {
    async normal(app) {
      const file = path.join(app.userData, 'preferences.json');
      for (const checkForUpdates of [true, false]) {
        expect(
          await ask(app, 'preferences:set', { checkForUpdates }),
        ).toMatchObject({ checkForUpdates });
        expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({
          checkForUpdates,
        });
      }
    },
    'no-parameters': refuses(
      'preferences:set',
      undefined,
      'Unknown preference.',
    ),
    'unknown-preference': refuses(
      'preferences:set',
      { color: 'blue' },
      'Unknown preference.',
    ),
    'wrong-value': refuses(
      'preferences:set',
      { checkForUpdates: 'yes' },
      'Unknown preference.',
    ),
  }),
);

const menu = (app: App): Promise<string[]> =>
  app.electron.evaluate(
    ({ Menu }) =>
      Menu.getApplicationMenu()?.items.map(({ label }) => label) ?? [],
  );

test(
  ...channel('language:change', {
    async normal(app) {
      for (const [language, view] of [
        ['fr', 'Vue'],
        ['en', 'View'],
      ]) {
        expect(await ask(app, 'language:change', { language })).toEqual({
          language,
        });
        expect(await menu(app)).toContain(view);
      }
    },
    async 'no-parameters'(app) {
      expect(await ask(app, 'language:change', undefined)).toEqual({
        language: 'en',
      });
      expect(await menu(app)).toContain('View');
    },
    async 'unknown-language'(app) {
      for (const language of ['de', '', 'constructor', 7]) {
        expect(await ask(app, 'language:change', { language })).toEqual({
          language: 'en',
        });
      }
      expect(await menu(app)).toContain('View');
    },
  }),
);

// --------------------------------------------------------------- recordings

const RECORDING = Buffer.from('a simulated recording');
/** Sends a recording as the interface does, which is not possible as JSON. */
const sendRecording = async (
  app: App,
  exchangeId?: string,
): Promise<Values & { id: string; blobPath: string }> => {
  const reply = await app.page.evaluate(
    ([id, bytes, patience]) =>
      new Promise((resolve) => {
        type Ipc = {
          once(channel: string, listener: (reply: unknown) => void): void;
          send(channel: string, request: unknown): void;
        };
        const { ipcRenderer } = (
          window as unknown as { electron: { ipcRenderer: Ipc } }
        ).electron;
        const responseChannel = `audio:post:one:response:${Date.now()}`;
        ipcRenderer.once(responseChannel, resolve);
        ipcRenderer.send('audio:post:one', {
          params: { exchangeId: id, blobBuffer: new Uint8Array(bytes).buffer },
          responseChannel,
        });
        setTimeout(() => resolve({ error: 'no answer' }), patience);
      }),
    [exchangeId, [...RECORDING], PATIENCE_MS] as const,
  );
  if ((reply as Values).error) throw new Error(String((reply as Values).error));
  return reply as Values & { id: string; blobPath: string };
};
const folderOf = (app: App): string => path.join(app.userData, 'saved_audios');

test(
  ...channel('audio:post:one', {
    async normal(app) {
      const [exchangeId] = (await running(app)).exchanges;
      const { id, blobPath } = await sendRecording(app, exchangeId);
      expect(path.dirname(blobPath)).toBe(folderOf(app));
      expect(fs.readFileSync(blobPath)).toEqual(RECORDING);
      expect(await rowOf(app, 'audio', id)).toMatchObject({
        exchangeId,
        blobPath,
        messageId: null,
        transcription: '',
      });
    },
    'no-parameters': refuses('audio:post:one'),
    'no-recording': async (app) => {
      const [exchangeId] = (await running(app)).exchanges;
      await refuses('audio:post:one', { exchangeId })(app);
    },
    'disk-full': async (app) => {
      const [exchangeId] = (await running(app)).exchanges;
      const before = fs.readdirSync(folderOf(app));
      await app.electron.evaluate(() => {
        const { appRequire } = (
          globalThis as unknown as {
            __botticelliE2E: { appRequire: NodeRequire };
          }
        ).__botticelliE2E;
        const files = appRequire('fs/promises');
        const { writeFile } = files;
        files.writeFile = async (
          file: string,
          content: Buffer,
        ): Promise<void> => {
          files.writeFile = writeFile;
          await writeFile(file, content.subarray(0, 2));
          throw new Error('ENOSPC: no space left on device, write');
        };
      });
      expect(await sendRecording(app, exchangeId)).toEqual({
        requestFailed: expect.stringContaining('no space left'),
      });
      expect(fs.readdirSync(folderOf(app))).toEqual(before);
    },
    'unknown-exchange': async (app) => {
      const before = await app.database.all('SELECT * FROM audio');
      await sendRecording(app, NOTHING).catch(() => undefined);
      await app.takeErrors();
      expect(await app.database.all('SELECT * FROM audio')).toEqual(before);
    },
  }),
);

test(
  ...channel('audio:delete:one', {
    async normal(app) {
      const [exchangeId] = (await running(app)).exchanges;
      const gone = await sendRecording(app, exchangeId);
      const stays = await sendRecording(app, exchangeId);
      await ask(app, 'audio:delete:one', { audioId: gone.id });
      expect(fs.existsSync(gone.blobPath)).toBe(false);
      expect(fs.existsSync(stays.blobPath)).toBe(true);
      expect(await rowOf(app, 'audio', gone.id)).toBeUndefined();
      expect(await rowOf(app, 'audio', stays.id)).toBeDefined();
    },
    'no-parameters': refuses('audio:delete:one'),
    'no-id': refuses('audio:delete:one', {}),
    'unknown-id': refuses('audio:delete:one', { audioId: NOTHING }),
    async outside(app) {
      const file = path.join(app.userData, 'other.webm');
      fs.writeFileSync(file, 'something else');
      await refuses('audio:delete:one', { audioId: '../other' })(app);
      expect(fs.existsSync(file)).toBe(true);
    },
  }),
);

/** A reply with a recording that has been turned into text. */
const spoken = async (
  app: App,
): Promise<{ message: { id: string }; audio: { id: string } }> => {
  const { exchanges, participant } = await running(app);
  const audio = await sendRecording(app, exchanges[0]);
  fs.writeFileSync(
    path.join(folderOf(app), `${audio.id}_resampled.wav`),
    RECORDING,
  );
  const message = await ask<{ id: string }>(app, 'message:post', {
    exchangeId: exchanges[0],
    content: 'Tulips.',
    sender: { id: participant },
    inputType: 'voice',
  });
  return { message, audio };
};

test(
  ...channel('audios:post:many', {
    async normal(app) {
      const { message, audio } = await spoken(app);
      const params = { message, savedAudios: [{ id: audio.id }] };
      await ask(app, 'audios:post:many', params);
      const files = fs.readdirSync(path.join(folderOf(app), message.id));
      expect(files).toEqual([`${audio.id}.webm`]);
      expect(await rowOf(app, 'audio', audio.id)).toMatchObject({
        messageId: message.id,
        blobPath: path.join(folderOf(app), message.id, files[0]),
      });
    },
    'not-copied': async (app) => {
      const { message, audio } = await spoken(app);
      const [exchangeId] = (await running(app)).exchanges;
      // there is no WAV of this one
      const other = await sendRecording(app, exchangeId);
      await ask(app, 'audios:post:many', {
        message,
        savedAudios: [{ id: other.id }, { id: audio.id }],
      });
      expect(await rowOf(app, 'audio', other.id)).toMatchObject({
        messageId: message.id,
        blobPath: other.blobPath,
      });
      expect(await rowOf(app, 'audio', audio.id)).toMatchObject({
        messageId: message.id,
        blobPath: path.join(folderOf(app), message.id, `${audio.id}.webm`),
      });
    },
    'no-parameters': refuses('audios:post:many'),
    'unknown-recording': async (app) => {
      const { message } = await spoken(app);
      await refuses('audios:post:many', {
        message,
        savedAudios: [{ id: NOTHING }],
      })(app);
    },
    'unknown-message': async (app) => {
      const { audio } = await spoken(app);
      await refuses('audios:post:many', {
        message: { id: NOTHING },
        savedAudios: [{ id: audio.id }],
      })(app);
    },
  }),
);

const understand = 'audio:transcription:generate';
test.describe('voice input', () => {
  test.use({ appOptions: { voice: { programs: true, model: true } } });

  test(
    ...channel(
      understand,
      {
        async normal(app) {
          const [exchangeId] = (await running(app)).exchanges;
          const { id: audioId, blobPath } = await sendRecording(
            app,
            exchangeId,
          );
          app.transcripts(' Tulips.\n');
          const { reply } = await app.send(understand, {
            audioId,
            blobPath,
            exchangeId,
            participantId: NOTHING,
          });
          expect(reply).toBe('Tulips.');
          expect(await rowOf(app, 'audio', audioId)).toMatchObject({
            transcription: 'Tulips.',
          });
        },
        'no-parameters': refuses(understand),
        'no-id': refuses(understand, {}),
        async deleted(app) {
          const [exchangeId] = (await running(app)).exchanges;
          const before = fs.readdirSync(folderOf(app));
          const { length } = app.voiceCalls;
          const { id: audioId, blobPath } = await sendRecording(
            app,
            exchangeId,
          );
          const release = app.holdTranscripts();
          app.transcripts(' Tulips.\n');
          const answer = app.send(understand, {
            audioId,
            blobPath,
            exchangeId,
            participantId: NOTHING,
          });
          // both programs have begun, and the second one is still at work
          await expect.poll(() => app.voiceCalls.length).toBe(length + 2);
          await ask(app, 'audio:delete:one', { audioId });
          release();
          await answer;
          await app.settle();
          expect(fs.readdirSync(folderOf(app))).toEqual(before);
        },
        async outside(app) {
          const file = path.join(app.userData, 'other.webm');
          fs.writeFileSync(file, 'something else');
          const { length } = app.voiceCalls;
          const { reply } = await app.send(understand, {
            audioId: NOTHING,
            blobPath: file,
            exchangeId: NOTHING,
            participantId: NOTHING,
          });
          expect(reply).toMatchObject({ error: 'Transcription failed' });
          expect(app.voiceCalls).toHaveLength(length);
        },
        'wrong-id': refuses(understand, {
          audioId: '../other',
          blobPath: 'other.webm',
          exchangeId: NOTHING,
          participantId: NOTHING,
        }),
        async missing(app) {
          const { reply } = await app.send(understand, {
            audioId: NOTHING,
            blobPath: path.join(folderOf(app), `${NOTHING}.webm`),
            exchangeId: NOTHING,
            participantId: NOTHING,
          });
          expect(reply).toEqual({
            error: 'Transcription failed',
            detail: 'The recording was not found.',
          });
        },
      },
      true,
    ),
  );

  test(
    ...channel(
      'voice:status',
      {
        async normal(app) {
          expect(await ask(app, 'voice:status', undefined)).toEqual({
            ffmpeg: true,
            whisper: true,
            model: true,
            available: true,
            missing: [],
            modelSize: MODEL_BYTES,
            downloading: false,
          });
          fs.rmSync(path.join(app.userData, 'models'), { recursive: true });
          const status = await ask(app, 'voice:status', undefined);
          expect(status).toMatchObject({
            ffmpeg: true,
            whisper: true,
            model: false,
            available: false,
          });
        },
      },
      true,
    ),
  );
});

// ------------------------------------------------- the model for voice input

const MODEL_PATH =
  '/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.bin';
const download = 'voice:model:download';
/** A download that cannot work leaves nothing behind. */
const failsWith =
  (content: Buffer | { status: number }, reason: string | RegExp): Check =>
  async (app) => {
    app.files.content.set(MODEL_PATH, content);
    const reply = await app.request(download);
    expect(reply).toEqual({ ok: false, error: expect.stringMatching(reason) });
    expect(fs.readdirSync(path.join(app.userData, 'models'))).toEqual([]);
  };

test(
  ...channel(
    download,
    {
      'not-found': failsWith({ status: 404 }, /HTTP 404/),
      'stops-early': failsWith(
        Buffer.alloc(1_000_000),
        /stopped early \(1000000 of 147951465 bytes\)/,
      ),
      'too-large': failsWith(
        Buffer.alloc(MODEL_BYTES + 1),
        /larger than expected/,
      ),
      'wrong-file': failsWith(Buffer.alloc(MODEL_BYTES), /checksum/),
      async twice(app) {
        app.files.content.set(MODEL_PATH, Buffer.alloc(10));
        const { length } = app.files.asked;
        await Promise.all([
          app.request(download, undefined),
          app.request(download, undefined),
        ]);
        expect(app.files.asked).toHaveLength(length + 1);
      },
    },
    true,
  ),
);

test(
  'the app says how far a download is',
  { annotation: covers('channels/voice:model:download:progress/normal') },
  async ({ app }) => {
    await app.page.evaluate(() => {
      const heard: unknown[] = [];
      Object.assign(window, { heard });
      type Ipc = {
        on(channel: string, listener: (news: unknown) => void): void;
      };
      const { ipcRenderer } = (
        window as unknown as { electron: { ipcRenderer: Ipc } }
      ).electron;
      ipcRenderer.on('voice:model:download:progress', (news) =>
        heard.push(news),
      );
    });
    app.files.content.set(MODEL_PATH, Buffer.alloc(1_000));
    await app.request(download);
    expect(
      await app.page.evaluate(
        () => (window as unknown as { heard: unknown[] }).heard,
      ),
    ).toEqual([{ received: 1_000, total: MODEL_BYTES }]);
  },
);

// ------------------------------------------------------------------ updates

type Updates = {
  mode: string;
  currentVersion: string;
  checkForUpdates: boolean;
  state: Values & { status: string };
};
const updates = (app: App): Promise<Updates> =>
  ask<Updates>(app, 'updates:status', undefined);

const WINDOWS = process.platform === 'win32';

test(
  ...channel(
    'updates:status',
    {
      async normal(app) {
        const { version } = JSON.parse(
          fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8'),
        );
        expect(await updates(app)).toEqual({
          mode: WINDOWS ? 'install' : 'download-page',
          currentVersion: version,
          checkForUpdates: false,
          state: { status: 'idle' },
        });
      },
    },
    true,
  ),
);

test(
  ...channel(
    'updates:check',
    {
      async normal(app) {
        publish(app, '99.0.0');
        expect(
          await ask<Updates>(app, 'updates:check', undefined),
        ).toMatchObject({
          state: {
            status: 'available',
            version: '99.0.0',
            releasePage:
              'https://github.com/juancarlosfarah/botticelli/releases/tag/v99.0.0',
          },
        });
        // nobody has asked for it yet
        expect(app.files.asked.filter((file) => file.endsWith('.zip'))).toEqual(
          [],
        );
      },
      async nothing(app) {
        const { currentVersion } = await updates(app);
        publish(app, currentVersion);
        expect(
          await ask<Updates>(app, 'updates:check', undefined),
        ).toMatchObject({
          state: { status: 'none', checkedAt: expect.any(String) },
        });
      },
      async failed(app) {
        app.files.content.clear();
        expect(
          await ask<Updates>(app, 'updates:check', undefined),
        ).toMatchObject({
          state: { status: 'error', message: expect.stringMatching(/404/) },
        });
      },
    },
    true,
  ),
);

test.describe('updates that the app can install', () => {
  test.use({ appOptions: INSTALLS_UPDATES });

  test(
    ...channel(
      'updates:get',
      {
        async nothing(app) {
          await pretendToUpdate(app);
          await ask(app, 'updates:get', undefined);
          expect(await asked(app)).toEqual([]);
          expect(app.noted().opened).toEqual([]);
        },
        async normal(app) {
          publish(app, '99.0.0');
          await ask(app, 'updates:check', undefined);
          await ask(app, 'updates:get', undefined);
          expect(await asked(app)).toEqual(['download']);
          await happens(app, 'download-progress', { percent: 41.7 });
          expect((await updates(app)).state).toEqual({
            status: 'downloading',
            version: '99.0.0',
            percent: 41,
          });
          await happens(app, 'update-downloaded', { version: '99.0.0' });
          expect((await updates(app)).state).toEqual({
            status: 'downloaded',
            version: '99.0.0',
          });
        },
      },
      true,
    ),
  );

  test(
    ...channel(
      'updates:install',
      {
        async nothing(app) {
          await pretendToUpdate(app);
          expect(await ask(app, 'updates:install', undefined)).toEqual({
            ok: true,
          });
          expect(await asked(app)).toEqual([]);
        },
        async normal(app) {
          publish(app, '99.0.0');
          await ask(app, 'updates:check', undefined);
          await happens(app, 'update-downloaded', { version: '99.0.0' });
          await ask(app, 'updates:install', undefined);
          expect(await asked(app)).toEqual(['install']);
        },
      },
      true,
    ),
  );
});

test(
  'the interface hears about each step of an update',
  { annotation: covers('channels/updates:changed/normal') },
  async ({ app }) => {
    await app.page.evaluate(() => {
      const heard: unknown[] = [];
      Object.assign(window, { heard });
      type Ipc = {
        on(channel: string, listener: (news: unknown) => void): void;
      };
      const { ipcRenderer } = (
        window as unknown as { electron: { ipcRenderer: Ipc } }
      ).electron;
      ipcRenderer.on('updates:changed', (news) =>
        heard.push((news as { state: { status: string } }).state.status),
      );
    });
    publish(app, '99.0.0');
    await ask(app, 'updates:check', undefined);
    expect(
      await app.page.evaluate(
        () => (window as unknown as { heard: unknown[] }).heard,
      ),
    ).toEqual(['checking', 'available']);
  },
);

// -------------------------------------------------------- the channels at all

const listening = (app: App): Promise<string[]> =>
  app.electron.evaluate(({ ipcMain }) => ipcMain.eventNames().map(String));

test(
  'every channel that the interface may use is answered',
  { annotation: covers('channels/all/answered') },
  async ({ sharedApp }) => {
    // `electron-log` has a channel of its own, and Electron listens to errors
    const names = (await listening(sharedApp)).filter(
      (name) => name !== 'error' && !name.startsWith('__ELECTRON_LOG'),
    );
    expect(names.sort()).toEqual([...REQUEST_CHANNELS].sort());
  },
);

test(
  'the interface can use no other channel',
  { annotation: covers('channels/all/others') },
  async ({ sharedApp }) => {
    const outcome = await sharedApp.page.evaluate(() => {
      type Ipc = Record<
        'send' | 'on' | 'once',
        (channel: unknown, listener: () => void) => void
      >;
      const { ipcRenderer } = (
        window as unknown as { electron: { ipcRenderer: Ipc } }
      ).electron;
      const channels = ['nothing', 'nothing:response', 'ELECTRON_BROWSER', 7];
      return channels.flatMap((channel) =>
        (['send', 'on', 'once'] as const).map((method) => {
          try {
            ipcRenderer[method](channel, () => undefined);
            return `${method} ${channel}`;
          } catch (error) {
            return /does not use/.test(String(error)) ? 'refused' : `${error}`;
          }
        }),
      );
    });
    expect(new Set(outcome)).toEqual(new Set(['refused']));
  },
);

test(
  'only the page of the app is answered',
  { annotation: covers('channels/all/other-pages') },
  async ({ sharedApp }) => {
    const id = await make.participant(sharedApp, 'Robin');
    const answers = await sharedApp.electron.evaluate(
      async ({ ipcMain, BrowserWindow }, [participant, patience]) => {
        const page = BrowserWindow.getAllWindows()[0].webContents.mainFrame.url;
        const answered: string[] = [];
        for (const url of [
          'https://example.org/',
          `${page.split('#')[0]}.html`,
          'about:blank',
          page,
        ]) {
          const sender = {
            send: (): unknown => answered.push(url === page ? 'own' : url),
          };
          ipcMain.emit(
            'agent:get:one',
            { senderFrame: { url }, sender },
            {
              params: { query: { id: participant } },
              responseChannel: 'agent:get:one:response',
            },
          );
          ipcMain.emit(
            'agent:human:participant:get:one',
            { senderFrame: { url }, sender },
            {
              params: { query: { id: participant } },
              responseChannel: 'agent:human:participant:get:one:response',
            },
          );
        }
        const wait = (ms: number): Promise<void> =>
          new Promise((go) => setTimeout(go, ms));
        for (let ms = 0; ms < patience && !answered.length; ms += 50) {
          await wait(50);
        }
        await wait(300);
        return answered;
      },
      [id, PATIENCE_MS] as const,
    );
    expect(answers).toEqual(['own']);
  },
);
