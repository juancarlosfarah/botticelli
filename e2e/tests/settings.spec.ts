// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Locator } from '@playwright/test';
import { spawnSync } from 'child_process';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

import { type App, MODEL_BYTES } from '../app/app';
import { PROVIDERS, fillModel } from '../app/build';
import { staysHidden } from '../app/chat';
import { make } from '../app/make';
import { KINDS, choose, field, main, openNewForm } from '../app/pages';
import {
  FULL,
  ask,
  onFullDisk,
  prepare,
  refuse,
  saveKeys,
} from '../app/prepare';
import {
  API_KEY,
  RESEARCHER,
  goTo,
  interactionLink,
  signIn,
  signOut,
} from '../app/screens';
import { expect, test } from '../app/test';
import {
  INSTALLS_UPDATES,
  asked,
  happens,
  newsOf,
  pretendToUpdate,
  publish,
} from '../app/updates';
import {
  answersIn,
  finder,
  placesIn,
  textsOf,
  translations,
} from '../checks/translations';
import { shortInterview } from '../experiments/plan';
import { covers, routes } from '../matrix/matrix';
import { SimulatedModel } from '../model/simulatedModel';

/** The settings of a researcher and of the app, on their screens. */

const heading = (app: App): Locator =>
  main(app).getByRole('heading', { level: 2 });
const button = (app: App, name: string): Locator =>
  main(app).getByRole('button', { name, exact: true });
const settingOf = async (app: App, email: string): Promise<unknown> =>
  (await app.database.all('SELECT * FROM setting WHERE email = ?', email))[0] ??
  null;
/** Chooses an entry of the app's menu. */
const fromMenu = (app: App, name: string): Promise<void> =>
  app.electron.evaluate(
    ({ Menu }, wanted) =>
      Menu.getApplicationMenu()
        ?.items.flatMap(({ submenu }) => submenu?.items ?? [])
        .find(({ label }) => label === wanted)
        ?.click(),
    name,
  );

test(
  'the model that new agents start with',
  {
    annotation: covers(
      'settings/page/normal',
      'settings/edit/normal',
      'settings/edit/reset',
      'settings/edit/own',
    ),
  },
  async ({ app }) => {
    const NOT_SET = 'Not set (new agents start with OpenAI)';
    await signIn(app);
    await goTo(app, '/settings');
    await expect(heading(app)).toHaveText('Settings');
    await expect(main(app)).toContainText(RESEARCHER);
    await expect(main(app)).toContainText(NOT_SET);

    await main(app).getByRole('link', { name: 'Edit' }).click();
    await expect(heading(app)).toHaveText('Edit Settings');
    await fillModel(app, {
      provider: 'openai-compatible',
      model: 'simulated-small',
      baseUrl: 'http://localhost:1234/v1/',
      parameters: { temperature: 0.4, topP: 0.8, maxTokens: 250 },
    });
    await button(app, 'Save').click();
    await expect(heading(app)).toHaveText('Settings');
    await expect(main(app)).toContainText(
      'OpenAI-compatible (http://localhost:1234/v1) · simulated-small',
    );
    expect(await settingOf(app, RESEARCHER)).toMatchObject({
      defaultModel: JSON.stringify({
        provider: 'openai-compatible',
        model: 'simulated-small',
        parameters: { temperature: 0.4, topP: 0.8, maxTokens: 250 },
        baseUrl: 'http://localhost:1234/v1',
      }),
    });

    // new Interviewers and evaluators start with it, with all its values
    for (const id of ['artificial-assistants', 'artificial-evaluators']) {
      const kind = KINDS.find((candidate) => candidate.id === id);
      if (!kind) throw new Error(id);
      await openNewForm(app, kind);
      await expect(field(app, 'Model')).toHaveValue('simulated-small');
      await expect(field(app, 'Base URL')).toHaveValue(
        'http://localhost:1234/v1',
      );
      await expect(field(app, 'Temperature')).toHaveValue('0.4');
      await expect(field(app, 'Top P')).toHaveValue('0.8');
      await expect(field(app, 'Max tokens')).toHaveValue('250');
    }

    // another researcher has settings of their own
    await signOut(app);
    await signIn(app, 'colleague@example.org');
    await goTo(app, '/settings');
    await expect(main(app)).toContainText(NOT_SET);
    await signOut(app);
    await signIn(app);

    await goTo(app, '/settings/edit');
    await expect(field(app, 'Model')).toHaveValue('simulated-small');
    await button(app, 'Reset to Default Settings').click();
    await expect(heading(app)).toHaveText('Settings');
    await expect(main(app)).toContainText(NOT_SET);
    expect(await settingOf(app, RESEARCHER)).toMatchObject({
      defaultModel: null,
      language: 'en',
    });
  },
);

test(
  'settings that cannot be saved say why',
  { annotation: covers('settings/edit/wrong-address') },
  async ({ app }) => {
    await signIn(app);
    await goTo(app, '/settings/edit');
    await fillModel(app, {
      provider: 'openai-compatible',
      model: 'simulated-small',
      baseUrl: 'ftp://models.example.org',
    });
    await button(app, 'Save').click();
    await app.settle();
    await expect(heading(app)).toHaveText('Edit Settings');
    expect(await settingOf(app, RESEARCHER)).toBeNull();
    await expect(main(app).getByRole('alert')).toHaveText(
      'The base URL must start with http:// or https://.',
    );
  },
);

test(
  'a default model that has lost the address of its server',
  { annotation: covers('settings/edit/no-address') },
  async ({ app }) => {
    const model = { provider: 'openai-compatible', model: 'simulated-small' };
    const save = async (baseUrl: string): Promise<void> => {
      await field(app, 'Base URL').fill(baseUrl);
      await button(app, 'Save').click();
      await expect(main(app)).toContainText(
        `OpenAI-compatible (${baseUrl}) · simulated-small`,
      );
      const { defaultModel } = (await settingOf(app, RESEARCHER)) as {
        defaultModel: string;
      };
      expect(JSON.parse(defaultModel)).toMatchObject({ ...model, baseUrl });
    };
    await signIn(app);
    await goTo(app, '/settings/edit');
    await fillModel(app, model);
    await save('http://localhost:1234/v1');

    // nobody can store this, but a file can be damaged
    await app.database.change(
      "UPDATE setting SET defaultModel = json_remove(defaultModel, '$.baseUrl')",
    );
    await app.reload();
    await signIn(app);
    await goTo(app, '/settings');
    await expect(main(app)).toContainText(
      'OpenAI-compatible · simulated-small',
    );
    await goTo(app, '/settings/edit');
    await expect(field(app, 'Base URL')).toHaveValue('');
    await save('http://localhost:5678/v1');
  },
);

test(
  'the language of the interface',
  {
    annotation: covers(
      'settings/language/page',
      'settings/language/saved',
      'settings/language/restart',
      'settings/language/own',
      'settings/language/offered',
      'settings/language/meanwhile-editing',
    ),
  },
  async ({ app }) => {
    const saved = (): Promise<unknown> =>
      settingOf(app, RESEARCHER).then(
        (setting) => (setting as { language?: string } | null)?.language,
      );
    await signIn(app);
    await goTo(app, '/settings');
    await expect(heading(app)).toHaveText('Settings');
    // one that is chosen on the settings page shows at once, and stays
    const select = (): Locator => main(app).getByRole('combobox');
    await expect(select()).toHaveText('English');
    await select().click();
    await expect(app.page.getByRole('option')).toHaveText([
      'English',
      'Français',
    ]);
    await app.page.getByRole('option', { name: 'Français' }).click();
    await expect(heading(app)).toHaveText('Paramètres');
    await expect(
      app.page.locator('.Sidebar').getByRole('menuitem', { name: 'Accueil' }),
    ).toBeVisible();
    await expect.poll(saved).toBe('fr');
    // the model for new agents is still not chosen
    expect(await settingOf(app, RESEARCHER)).toMatchObject({
      defaultModel: null,
    });
    await app.close();
    await app.open();
    await expect(
      app.page.getByRole('button', { name: 'Connexion' }),
    ).toBeVisible();
    await signIn(app);
    await goTo(app, '/settings');
    await expect(heading(app)).toHaveText('Paramètres');
    await select().click();
    await app.page.getByRole('option', { name: 'English' }).click();
    await expect(heading(app)).toHaveText('Settings');
    await expect.poll(saved).toBe('en');

    // one that is saved with the other settings does, too
    await goTo(app, '/settings/edit');
    await field(app, 'Model').fill('simulated-small');
    const language = main(app).getByRole('combobox', { name: 'Language' });
    await expect(language).toHaveValue('English');
    await language.click();
    await expect(app.page.getByRole('option')).toHaveText([
      'English',
      'Français',
    ]);
    await app.page.getByRole('option', { name: 'Français' }).click();
    await expect(heading(app)).toHaveText('Edit Settings');
    await button(app, 'Save').click();
    await expect(heading(app)).toHaveText('Paramètres');
    expect(await saved()).toBe('fr');

    // one that is chosen in the menu leaves alone what is being typed
    await goTo(app, '/settings/edit');
    await field(app, 'Modèle').fill('simulated-large');
    await fromMenu(app, 'English');
    await expect(heading(app)).toHaveText('Edit Settings');
    await expect(language).toHaveValue('English');
    await expect(field(app, 'Model')).toHaveValue('simulated-large');
    await button(app, 'Save').click();
    await expect(heading(app)).toHaveText('Settings');
    expect(await settingOf(app, RESEARCHER)).toMatchObject({
      language: 'en',
      defaultModel: expect.stringContaining('simulated-large'),
    });

    // colleagues find their own language
    await goTo(app, '/settings');
    await signOut(app);
    await signIn(app, 'colleague@example.org');
    await goTo(app, '/settings');
    await select().click();
    await app.page.getByRole('option', { name: 'Français' }).click();
    await expect(heading(app)).toHaveText('Paramètres');
    await signOut(app);
    await signIn(app);
    await goTo(app, '/settings');
    await expect(heading(app)).toHaveText('Settings');
  },
);

test(
  'a language that is chosen while nobody is signed in',
  { annotation: covers('settings/language/signed-out') },
  async ({ app }) => {
    const COLLEAGUE = 'colleague@example.org';
    const saved = (): Promise<unknown> =>
      app.database.all('SELECT email, language FROM setting ORDER BY email');
    const isFrench = (): Promise<void> =>
      expect(app.page.getByRole('button', { name: 'Connexion' })).toBeVisible();
    await signIn(app);
    await fromMenu(app, 'English');
    const own = { email: RESEARCHER, language: 'en' };
    await expect.poll(saved).toEqual([own]);

    // after a restart, the app still knows who was here last
    await app.close();
    await app.open();
    await fromMenu(app, 'Français');
    await isFrench();
    await signIn(app);
    await goTo(app, '/settings');
    await expect(heading(app)).toHaveText('Settings');
    expect(await saved()).toEqual([own]);

    // somebody without settings keeps what they have chosen
    await signOut(app);
    await fromMenu(app, 'Français');
    await isFrench();
    await signIn(app, COLLEAGUE);
    const theirs = { email: COLLEAGUE, language: 'fr' };
    await expect.poll(saved).toEqual([theirs, own]);
    await app.close();
    await app.open();
    await signIn(app, COLLEAGUE);
    await goTo(app, '/settings');
    await expect(heading(app)).toHaveText('Paramètres');
  },
);

test(
  'of two languages chosen one right after the other, the last one stays',
  { annotation: covers('settings/language/twice') },
  async ({ app }) => {
    await signIn(app);
    await goTo(app, '/settings');
    // as on a busy computer: whatever the main process says arrives later
    await app.electron.evaluate(({ BrowserWindow }) => {
      const { webContents } = BrowserWindow.getAllWindows()[0];
      const send = webContents.send.bind(webContents);
      webContents.send = (...said): void =>
        void setTimeout(() => send(...said), 500);
    });
    for (const name of ['Français', 'English']) {
      await main(app).getByRole('combobox').click();
      await app.page.getByRole('option', { name }).click();
    }
    await expect
      .poll(() => settingOf(app, RESEARCHER))
      .toMatchObject({ language: 'en' });
    // until the page has heard of everything that this has led to
    for (let times = 0; times < 3; times += 1) await app.settle();
    await expect(heading(app)).toHaveText('Settings');
    await staysHidden(main(app).getByText('Paramètres'), 2_000);
  },
);

test(
  'a language that an earlier version offered, but the interface never had',
  { annotation: covers('settings/language/unknown') },
  async ({ app }) => {
    await signIn(app);
    await app.database.change(
      "INSERT INTO setting (id, email, language) VALUES ('1', ?, 'de')",
      RESEARCHER,
    );
    await signOut(app);
    await signIn(app);
    await goTo(app, '/settings');
    await expect(heading(app)).toHaveText('Settings');
    await expect(main(app).getByRole('combobox')).toHaveText('English');
    await goTo(app, '/settings/edit');
    await expect(
      main(app).getByRole('combobox', { name: 'Language' }),
    ).toHaveValue('English');
  },
);

test(
  'every text of the interface exists in French',
  { annotation: covers('settings/language/translated') },
  () => {
    const french = translations('fr');
    const source = path.resolve(__dirname, '../../src');
    const { looked, fixed } = textsOf(path.join(source, 'renderer/src'));
    expect(looked.filter((text) => !(text in french))).toEqual([]);
    expect(fixed).toEqual([]);
    // what the main process says, with something in each place
    const known = finder(french);
    for (const folder of ['main', 'shared']) {
      const said = answersIn(path.join(source, folder));
      expect(said.length, folder).toBeGreaterThan(5);
      expect(
        said.filter((text) => !known(text.replace(/{{}}/g, 'x'))),
        folder,
      ).toEqual([]);
    }
    // with the same places for names, dates and numbers
    for (const [text, translated] of Object.entries(french)) {
      expect(placesIn(translated), text).toEqual(placesIn(text));
    }
  },
);

test(
  'what the main process says is in the chosen language',
  { annotation: covers('settings/language/answers') },
  async ({ app }) => {
    const french = translations('fr');
    const said = (text: string, values: Record<string, unknown> = {}): string =>
      french[text].replace(/{{(\w+)}}/g, (_place, name) => `${values[name]}`);
    await signIn(app);
    await fromMenu(app, 'Français');
    await goTo(app, '/settings/language-models/setup');
    const tryIt = button(app, french['Test connection']);
    await tryIt.click();
    await expect(status(app)).toHaveText(
      said(
        'No API key is saved for {{provider}}. Add one in Settings → Language model providers.',
        { provider: 'OpenAI' },
      ),
    );
    // what the provider says stays as it is
    await main(app).getByLabel(french['API key']).fill(API_KEY);
    app.model.next({ status: 401, message: 'Wrong key.' });
    await tryIt.click();
    await expect(status(app)).toHaveText(
      said('{{host}} rejected the API key (HTTP {{status}}){{detail}}', {
        host: 'api.openai.com',
        status: 401,
        detail: ': Wrong key.',
      }),
    );

    await goTo(app, '/experiments');
    fs.writeFileSync(app.file('notes.json'), 'Not an Experiment');
    await app.answerDialog(app.file('notes.json'));
    await button(app, french['Import…']).click();
    await expect(main(app).getByRole('alert')).toHaveText(
      said('This file cannot be imported.') +
        said('The file is not valid JSON.'),
    );
    expect(app.noted().dialogs[0].options.filters).toEqual([
      { name: said('Botticelli experiment'), extensions: ['json'] },
    ]);
  },
);

test(
  'no page mixes the languages',
  { annotation: covers('settings/language/pages') },
  async ({ app }) => {
    const { page } = app;
    const english = finder(translations('fr'));
    await prepare(app, shortInterview());
    const evaluator = await make.evaluator(app, 'A');
    const agents = {
      'artificial/evaluators': evaluator,
      'artificial/participants': await make.artificialParticipant(app, 'B'),
      'artificial/assistants': await make.assistant(app, 'C'),
      'human/assistants': await make.humanAssistant(app, 'D'),
      'human/participants': await make.participant(app, 'E'),
    };
    await make.trigger(app, 'F', { evaluator });
    await make.simulation(app, 'G');
    await goTo(app, '/settings');
    await main(app).getByRole('combobox').click();
    await page.getByRole('option', { name: 'Français' }).click();
    await expect(heading(app)).toHaveText('Paramètres');

    // the address of each page, with something that exists
    let addresses = routes.join('\n');
    for (const [kind, id] of Object.entries(agents)) {
      addresses = addresses.replaceAll(`${kind}/:agentId`, `${kind}/${id}`);
    }
    for (const table of [
      'experiment',
      'simulation',
      'interaction_template',
      'interaction',
      'exchange_template',
      'exchange',
      'trigger',
    ]) {
      const [{ id }] = await app.database.all(`SELECT id FROM ${table}`);
      const name = table.replace(/_(.)/g, (_, letter) => letter.toUpperCase());
      addresses = addresses.replaceAll(`:${name}Id`, String(id));
    }
    const mixed: Record<string, string[]> = {};
    const look = async (route: string): Promise<void> => {
      const texts = await page.evaluate(() => {
        const found: string[] = [];
        const texts = document.createTreeWalker(
          document.body,
          NodeFilter.SHOW_TEXT,
        );
        while (texts.nextNode()) found.push(texts.currentNode.nodeValue ?? '');
        const names = ['aria-label', 'placeholder', 'title', 'alt'];
        for (const element of document.querySelectorAll('*')) {
          found.push(...names.map((name) => element.getAttribute(name) ?? ''));
        }
        return found.map((text) => text.trim()).filter(Boolean);
      });
      const inEnglish = [...new Set(texts)].filter(english);
      if (inEnglish.length) mixed[route] = inEnglish;
    };
    const pages = addresses
      .split('\n')
      // the interview has a test of its own
      .filter((address) => !address.includes(':participantId'));
    expect(pages.filter((address) => address.includes(':'))).toEqual([]);
    for (const address of pages) {
      await goTo(app, address);
      await app.settle();
      // only the login page has no sidebar, and nothing that it is next to
      const all = page.locator('#root');
      await expect(address === '/login' ? all : main(app)).not.toBeEmpty();
      await look(address);
    }
    expect(mixed).toEqual({});
  },
);

// --------------------------------------------------------------------- keys

const row = (app: App, provider: string): Locator =>
  main(app).locator('tbody > tr').filter({ hasText: provider });
const status = (app: App): Locator => main(app).getByRole('status');
/** Everything that the app has written to the disk. */
const onDisk = (app: App): string[] =>
  fs
    .readdirSync(app.root, { recursive: true })
    .map((file) => path.join(app.root, String(file)))
    // leaves out Chromium's links that lead nowhere
    .filter((file) => fs.lstatSync(file).isFile())
    .map((file) => {
      try {
        return fs.readFileSync(file, 'latin1');
      } catch (error) {
        // on Windows, nobody can read what Chromium is using
        const { code } = error as NodeJS.ErrnoException;
        if (app.isRunning && code === 'EBUSY') return '';
        throw error;
      }
    });
function expectNoKey(texts: string[]): void {
  for (const key of [API_KEY, 'sk-another-0123456789', 'sk-wrong-9876543210']) {
    expect(
      texts.some((text) => text.includes(key)),
      key,
    ).toBe(false);
  }
}
/** Answers the question whether to remove a key, and returns the question. */
const answerQuestion = (app: App, answer: boolean): Promise<void> =>
  app.page.evaluate((yes) => {
    window.confirm = (question): boolean => {
      Object.assign(window, { question });
      return yes;
    };
  }, answer);

test(
  'a key is typed, tested, saved, replaced and removed',
  {
    annotation: covers(
      'settings/keys/normal',
      'settings/keys/replaced',
      'settings/keys/removed',
      'settings/keys/never-shown',
      'settings/model/normal',
      'settings/model/failed',
      'settings/model/suggestions',
    ),
  },
  async ({ app }) => {
    const { model, page } = app;
    await signIn(app);
    await goTo(app, '/settings');
    await main(app).getByRole('link', { name: 'Manage API keys' }).click();
    await expect(heading(app)).toHaveText('Language model providers');
    await expect(main(app).locator('tbody > tr')).toHaveCount(4);
    for (const name of ['OpenAI', 'Anthropic', 'Google Gemini']) {
      await expect(row(app, name).first()).toContainText('Not saved');
    }
    await expect(row(app, 'OpenAI-compatible')).toContainText(
      'Not needed for most local servers',
    );

    await row(app, 'Anthropic').getByRole('button', { name: 'Set up' }).click();
    await expect(heading(app)).toHaveText('Set up a language model');
    await expect(
      main(app).getByRole('combobox', { name: 'Provider' }),
    ).toHaveText('Anthropic');
    // a wrong key first: what the provider says, without the key
    const key = main(app).getByLabel('API key');
    await expect(key).toHaveAttribute('type', 'password');
    await key.fill('sk-wrong-9876543210');
    model.next({ status: 401, message: 'Wrong key: sk-wrong-9876543210.' });
    await button(app, 'Test connection').click();
    await expect(status(app)).toContainText('Wrong key: [redacted]');
    await key.fill(API_KEY);
    await button(app, 'Test connection').click();
    await expect(status(app)).toHaveText('Connected. 2 models available.');
    // the provider's own models are suggested now
    await field(app, 'Model').fill('simulated');
    await expect(page.getByRole('option')).toHaveText(model.models);
    await page.getByRole('option', { name: 'simulated-small' }).click();
    expect(await ask(app, 'llm:providers:status', {})).toMatchObject({
      providers: Array(4).fill({ saved: false }),
    });
    await button(app, 'Save').click();

    await expect(heading(app)).toHaveText('Language model providers');
    const { providers } = await ask<{
      providers: { provider: string; updatedAt?: string }[];
    }>(app, 'llm:providers:status', {});
    const { updatedAt = '' } =
      providers.find(({ provider }) => provider === 'anthropic') ?? {};
    // the day comes first
    const today = new Date(updatedAt).toLocaleDateString('en-GB');
    await expect(row(app, 'Anthropic')).toContainText(`Saved ${today}`);
    // what was chosen with it is what new agents start with
    expect(await settingOf(app, RESEARCHER)).toMatchObject({
      defaultModel: expect.stringContaining('"model":"simulated-small"'),
    });

    // a new key replaces it; an empty field keeps it
    await row(app, 'Anthropic')
      .getByRole('button', { name: 'Replace key' })
      .click();
    await expect(key).toHaveValue('');
    await button(app, 'Test connection').click();
    await expect(status(app)).toContainText('Connected.');
    const used = (): unknown => model.calls[model.calls.length - 1].headers;
    expect(used()).toMatchObject({ 'x-api-key': API_KEY });
    await button(app, 'Save').click();
    await row(app, 'Anthropic')
      .getByRole('button', { name: 'Replace key' })
      .click();
    await key.fill('sk-another-0123456789');
    await button(app, 'Save').click();
    await expect(heading(app)).toHaveText('Language model providers');
    await ask(app, 'llm:connection:test', { provider: 'anthropic' });
    expect(used()).toMatchObject({ 'x-api-key': 'sk-another-0123456789' });

    // none of them is anywhere to be read
    expectNoKey([
      await page.content(),
      await page.evaluate(() => JSON.stringify({ ...localStorage })),
      JSON.stringify(await app.database.everything()),
      ...onDisk(app),
    ]);

    const remove = row(app, 'Anthropic').getByRole('button', {
      name: 'Remove key',
    });
    await answerQuestion(app, false);
    await remove.click();
    expect(
      await page.evaluate(
        () => (window as unknown as { question: string }).question,
      ),
    ).toBe('Remove the saved API key for Anthropic?');
    await app.settle();
    await expect(row(app, 'Anthropic')).toContainText('Saved');
    await answerQuestion(app, true);
    await remove.click();
    await expect(row(app, 'Anthropic')).toContainText('Not saved');
    expect(await ask(app, 'llm:providers:status', {})).toMatchObject({
      providers: Array(4).fill({ saved: false }),
    });
    await app.close();
    expectNoKey(onDisk(app));
  },
);

/** Puts a folder where the app is going to write a file, so that it cannot. */
function block(app: App, file: string): () => void {
  const folder = path.join(app.userData, file);
  fs.mkdirSync(folder);
  return () => fs.rmdirSync(folder);
}

test(
  'a key that could not be removed is still there, and the page says why',
  { annotation: covers('settings/keys/not-removed') },
  async ({ app }) => {
    await saveKeys(app);
    await signIn(app);
    await goTo(app, '/settings/language-models');
    const pid = await app.electron.evaluate(() => process.pid);
    const unblock = block(app, `credentials.json.${pid}.tmp`);
    const problem = main(app).getByRole('alert');
    const remove = row(app, 'Anthropic').getByRole('button', {
      name: 'Remove key',
    });
    await answerQuestion(app, true);
    await remove.click();
    await expect(problem).toContainText('EISDIR');
    await app.settle();
    await expect(problem).toContainText('EISDIR');
    await expect(row(app, 'Anthropic')).toContainText('Saved');

    unblock();
    await remove.click();
    await expect(row(app, 'Anthropic')).toContainText('Not saved');
    await expect(problem).toHaveCount(0);
  },
);

test(
  'the pages can be used if the system does not answer about its storage',
  { annotation: covers('settings/keys/no-answer') },
  async ({ app }) => {
    await app.electron.evaluate(({ safeStorage }) => {
      safeStorage.isAsyncEncryptionAvailable = (): Promise<boolean> =>
        Promise.reject(new Error('The keychain does not answer.'));
    });
    await signIn(app);
    await expect(heading(app)).toHaveText('Set up Botticelli');
    await expect(main(app)).toContainText('No API key is saved yet.');
    await goTo(app, '/home');
    await expect(main(app).getByRole('alert')).toContainText('No API key');
    await goTo(app, '/agents/artificial/assistants/new');
    await expect(main(app).getByRole('alert')).toContainText('No API key');
    await goTo(app, '/settings/language-models');
    await expect(main(app)).toContainText('The keychain does not answer.');
  },
);

test(
  'each server of one’s own has a key of its own',
  {
    annotation: covers(
      'settings/keys/own-servers',
      'settings/keys/own-server-again',
      'settings/model/no-key',
      'settings/model/not-now',
    ),
  },
  async ({ app }) => {
    const { model } = app;
    await signIn(app);
    await goTo(app, '/settings/language-models');
    await main(app)
      .getByRole('button', { name: 'Set up a language model' })
      .click();
    await expect(heading(app)).toHaveText('Set up a language model');
    // a hosted provider needs a key before anything is asked
    await button(app, 'Test connection').click();
    await expect(status(app)).toContainText(/key/i);
    expect(model.calls).toEqual([]);
    await button(app, 'Not now').click();
    await expect(heading(app)).toHaveText('Language model providers');

    // a server of one's own may do without
    const set = async (baseUrl: string, apiKey: string): Promise<void> => {
      await goTo(app, '/settings/language-models/setup');
      await choose(app, 'Provider', PROVIDERS['openai-compatible']);
      await field(app, 'Base URL').fill(baseUrl);
      await field(app, 'Model').fill('simulated-small');
      await main(app).getByLabel('API key').fill(apiKey);
    };
    await set(model.compatibleBaseUrl, '');
    await button(app, 'Test connection').click();
    await expect(status(app)).toHaveText('Connected. 2 models available.');
    expect(model.calls[0].headers.authorization).toBeUndefined();

    const second = await SimulatedModel.start();
    const other = row(app, second.compatibleBaseUrl);
    const servers = [
      { server: model, apiKey: 'sk-one-0123456789' },
      { server: second, apiKey: 'sk-two-0123456789' },
    ].map((own) => ({ ...own, baseUrl: own.server.compatibleBaseUrl }));
    try {
      for (const { baseUrl, apiKey } of servers) {
        await set(baseUrl, apiKey);
        await button(app, 'Save').click();
        await expect(row(app, baseUrl)).toContainText('Saved');
      }
      for (const { server, baseUrl, apiKey } of servers) {
        const provider = 'openai-compatible';
        await ask(app, 'llm:connection:test', { provider, baseUrl });
        expect(server.calls[server.calls.length - 1].headers).toMatchObject({
          authorization: `Bearer ${apiKey}`,
        });
      }
    } finally {
      await second.stop();
    }
    await goTo(app, '/setup');
    for (const { baseUrl } of servers) {
      await expect(main(app)).toContainText(`OpenAI-compatible (${baseUrl})`);
    }
    // each has a form of its own, whatever new agents start with
    const expectForm = async (): Promise<void> => {
      await goTo(app, '/settings/language-models');
      await row(app, model.compatibleBaseUrl)
        .getByRole('button', { name: 'Replace key' })
        .click();
      await expect(field(app, 'Base URL')).toHaveValue(model.compatibleBaseUrl);
    };
    await expectForm();
    const defaultModel = { provider: 'openai', model: 'simulated-large' };
    await ask(app, 'setting:patch:one', { email: RESEARCHER, defaultModel });
    await app.reload();
    await signIn(app);
    await expectForm();
    await goTo(app, '/settings/language-models');
    await answerQuestion(app, true);
    await other.getByRole('button', { name: 'Remove key' }).click();
    await expect(other).toHaveCount(0);
    await expect(row(app, model.compatibleBaseUrl)).toContainText('Saved');
  },
);

test(
  'a default model that could not be saved: the page says why, and one can try again',
  { annotation: covers('settings/model/not-saved') },
  async ({ app }) => {
    await signIn(app);
    await goTo(app, '/settings/language-models/setup');
    await field(app, 'Model').fill('simulated-small');
    await onFullDisk(app, 'setting', async () => {
      await button(app, 'Save').click();
      await expect(status(app)).toContainText(FULL);
    });
    await expect(field(app, 'Model')).toHaveValue('simulated-small');
    await button(app, 'Save').click();
    await expect(heading(app)).toHaveText('Language model providers');
    expect(await settingOf(app, RESEARCHER)).toMatchObject({
      defaultModel: expect.stringContaining('simulated-small'),
    });
  },
);

/** No key can be saved, and the app says so wherever somebody would try. */
async function expectNoStorage(app: App): Promise<void> {
  const REASON = 'Secure storage is not available on this system';
  await signIn(app);
  await goTo(app, '/settings/language-models');
  await expect(main(app)).toContainText(REASON);
  await row(app, 'Anthropic').getByRole('button', { name: 'Set up' }).click();
  await main(app).getByLabel('API key').fill(API_KEY);
  await button(app, 'Save').click();
  await expect(status(app)).toContainText(REASON);
  expect(fs.existsSync(path.join(app.userData, 'credentials.json'))).toBe(
    false,
  );
}

test.describe('without the secure storage of the system', () => {
  test.use({ appOptions: { settings: { secureStorage: false } } });

  test(
    'no key can be saved, and the app says why',
    { annotation: covers('settings/keys/no-secure-storage') },
    async ({ app }) => {
      await expectNoStorage(app);
    },
  );
});

// other systems always have one
if (process.platform === 'linux') {
  test.describe('without a keyring', () => {
    test.use({
      appOptions: {
        settings: { secureStorage: 'none' },
        // also on a computer that has one
        args: ['--password-store=basic'],
      },
    });

    test(
      'the app does not take the key that is built into Chromium for one',
      { annotation: covers('settings/keys/no-keyring') },
      async ({ app }) => {
        await expectNoStorage(app);
      },
    );
  });
}

test.describe('with a file of keys that is damaged', () => {
  const damaged = '{ "version": 1, "entries": {';
  test.use({ appOptions: { userData: { 'credentials.json': damaged } } });

  test(
    'the app says so, and does not overwrite it',
    { annotation: covers('settings/keys/damaged') },
    async ({ app }) => {
      await signIn(app);
      await goTo(app, '/settings/language-models');
      await expect(main(app).getByRole('alert')).toContainText('JSON');
      await expect(main(app).locator('tbody > tr')).toHaveCount(4);
      await goTo(app, '/settings/language-models/setup?provider=openai');
      await main(app).getByLabel('API key').fill(API_KEY);
      await button(app, 'Save').click();
      await expect(status(app)).toContainText('JSON');
      expect(
        fs.readFileSync(path.join(app.userData, 'credentials.json'), 'utf8'),
      ).toBe(damaged);
    },
  );
});

test.describe('with keys from another computer', () => {
  const value = Buffer.from('v10 encrypted elsewhere').toString('base64');
  const updatedAt = '2026-12-01T00:00:00.000Z';
  const entries = { openai: { value, updatedAt } };
  test.use({
    appOptions: {
      userData: { 'credentials.json': JSON.stringify({ version: 1, entries }) },
    },
  });

  test(
    'the app says that it cannot read them, and takes a new one',
    { annotation: covers('settings/keys/other-computer') },
    async ({ app }) => {
      await signIn(app);
      await goTo(app, '/settings/language-models/setup?provider=openai');
      await button(app, 'Test connection').click();
      await expect(status(app)).toContainText(/decrypt/i);
      expect(app.model.calls).toEqual([]);
      await main(app).getByLabel('API key').fill(API_KEY);
      await button(app, 'Save').click();
      await expect(heading(app)).toHaveText('Language model providers');
      await ask(app, 'llm:connection:test', { provider: 'openai' });
      expect(app.model.calls[0].headers).toMatchObject({
        authorization: `Bearer ${API_KEY}`,
      });
    },
  );
});

for (const installed of [true, false]) {
  test.describe(
    installed ? 'an installed copy' : 'a copy that runs from source',
    () => {
      const variables = {
        openai: 'OPENAI_API_KEY',
        anthropic: 'ANTHROPIC_API_KEY',
        google: 'GEMINI_API_KEY',
      };
      test.use({
        appOptions: {
          installed,
          // a copy from source gets the developer tools for React
          settings: { expectedHosts: ['clients2.google.com'] },
          env: Object.fromEntries(
            Object.entries(variables).map(([provider, name]) => [
              name,
              `sk-${provider}-from-the-environment`,
            ]),
          ),
        },
      });

      test(
        installed
          ? 'takes no key from the environment'
          : 'takes keys from the environment, and does not look for updates',
        {
          annotation: covers(
            ...(installed
              ? ['settings/keys/environment-installed']
              : ['settings/keys/environment', 'settings/setup/from-source']),
          ),
        },
        async ({ app }) => {
          for (const provider of Object.keys(variables)) {
            const reply = await app.request<{ ok: boolean }>(
              'llm:connection:test',
              { provider },
            );
            expect(reply?.ok, provider).toBe(!installed);
            if (!installed) {
              const { headers } = app.model.calls[app.model.calls.length - 1];
              expect(JSON.stringify(headers)).toContain(
                `sk-${provider}-from-the-environment`,
              );
            }
          }
          if (installed) {
            expect(app.model.calls).toEqual([]);
            return;
          }
          await signIn(app);
          await goTo(app, '/setup');
          await expect(main(app)).toContainText(
            'This copy runs from the source code, so it does not.',
          );
          await expect(button(app, 'Check now')).toHaveCount(0);
          await ask(app, 'updates:check', undefined);
          expect(app.files.asked).toEqual([]);
        },
      );
    },
  );
}

// ---------------------------------------------------------- the set-up page

const MODEL = {
  path: '/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.bin',
  sha256: '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe',
};

test(
  'the set-up page says what is ready and what is missing',
  { annotation: covers('settings/setup/keys', 'settings/setup/no-programs') },
  async ({ app }) => {
    await signIn(app);
    await expect(heading(app)).toHaveText('Set up Botticelli');
    await expect(main(app)).toContainText('No API key is saved yet.');
    await expect(main(app)).toContainText(
      'does not include ffmpeg and whisper.cpp, so voice input is unavailable here',
    );
    await expect(button(app, 'Download the model')).toHaveCount(0);
    await main(app)
      .getByRole('link', { name: 'Set up a language model' })
      .click();
    await main(app).getByLabel('API key').fill(API_KEY);
    await button(app, 'Save').click();
    await expect(heading(app)).toHaveText('Language model providers');
    await goTo(app, '/setup');
    await expect(main(app)).toContainText('A key is saved for: OpenAI.');
    await expect(
      main(app).getByRole('link', { name: 'Change the language model' }),
    ).toBeVisible();
  },
);

test.describe('with the programs for voice input', () => {
  test.use({ appOptions: { voice: { programs: true } } });

  test(
    'the model for voice input is downloaded from the set-up page',
    {
      annotation: covers(
        'settings/setup/download',
        'settings/setup/come-back',
        'settings/setup/cut-short',
        'settings/setup/ready',
      ),
    },
    async ({ app }) => {
      await signIn(app);
      await expect(main(app)).toContainText(
        'speech recognition model (148 MB)',
      );
      let finish = (): void => undefined;
      app.files.content.set(MODEL.path, (answer) => {
        answer.writeHead(200);
        answer.write(Buffer.alloc(74_000_000));
        // the app tells how far it is each time something arrives, but at
        // most five times a second
        const more = setInterval(() => answer.write('.'), 300);
        finish = (): void => {
          clearInterval(more);
          answer.end();
        };
      });
      await button(app, 'Download the model').click();
      await expect(main(app)).toContainText('74 of 148 MB');
      await expect(main(app).getByRole('progressbar')).toHaveAttribute(
        'aria-valuenow',
        '50',
      );
      // it goes on without the page
      await goTo(app, '/home');
      await goTo(app, '/setup');
      await expect(main(app)).toContainText('74 of 148 MB');
      // the connection ends too early
      finish();
      await expect(status(app)).toContainText('The download stopped early');

      // nothing is left of it. A part of the model, copied by hand, is of no
      // use either.
      const models = path.join(app.userData, 'models');
      expect(fs.readdirSync(models)).toEqual([]);
      fs.writeFileSync(path.join(models, 'ggml-base.bin'), 'GGML');
      await goTo(app, '/home');
      await goTo(app, '/setup');
      await expect(button(app, 'Download the model')).toBeVisible();

      // now all of it arrives. It is not the model, so its checksum has to be
      // taken for that of the model
      app.files.content.set(MODEL.path, (answer) =>
        answer.writeHead(200).end(Buffer.alloc(MODEL_BYTES)),
      );
      await app.electron.evaluate((_electron, sha256) => {
        const { __botticelliE2E: state } = globalThis as unknown as {
          __botticelliE2E: { appRequire: NodeRequire };
        };
        const crypto = state.appRequire('crypto');
        const { createHash } = crypto;
        crypto.createHash = (name: string): unknown =>
          Object.assign(createHash(name), { digest: () => sha256 });
      }, MODEL.sha256);
      await button(app, 'Download the model').click();
      await expect(main(app)).toContainText('Voice input is ready.', {
        timeout: 60_000,
      });
      await expect(status(app)).toHaveCount(0);
      await expect(button(app, 'Download the model')).toHaveCount(0);
      expect(fs.readdirSync(models)).toEqual(['ggml-base.bin']);
      expect(fs.statSync(path.join(models, 'ggml-base.bin')).size).toBe(
        MODEL_BYTES,
      );
      await goTo(app, '/home');
      await goTo(app, '/setup');
      await expect(main(app)).toContainText('Voice input is ready.');
    },
  );
});

for (const [there, missing] of [
  ['ffmpeg', 'whisper.cpp'],
  ['whisper-cli', 'ffmpeg'],
]) {
  test.describe(`with ${there} alone`, () => {
    test.use({ appOptions: { voice: { programs: [there] } } });

    test(
      `the set-up page says that ${missing} is missing`,
      { annotation: covers('settings/setup/one-program') },
      async ({ app }) => {
        await signIn(app);
        await expect(main(app)).toContainText(
          `This copy of Botticelli does not include ${missing}, so voice input is unavailable here.`,
        );
        await expect(button(app, 'Download the model')).toHaveCount(0);
      },
    );
  });
}

test(
  'the set-up page says what it could not find out, and what it could not do',
  { annotation: covers('settings/setup/failed') },
  async ({ app }) => {
    await signIn(app);
    await expect(heading(app)).toHaveText('Set up Botticelli');
    const toggle = field(app, 'Check for updates when Botticelli starts');
    const unblock = block(app, 'preferences.json.tmp');
    await expect(toggle).toBeChecked({ checked: false });
    await toggle.click();
    await expect(status(app)).toContainText('EISDIR');
    // it shows what is stored
    await expect(toggle).not.toBeChecked();
    unblock();
    await toggle.click();
    await expect(toggle).toBeChecked();
    await expect(status(app)).toHaveCount(0);

    await refuse(app, 'updates:check', 'Nobody knows.');
    await button(app, 'Check now').click();
    await expect(status(app)).toHaveText('Nobody knows.');

    await refuse(app, 'voice:status', 'Nobody has looked.');
    await refuse(app, 'updates:status', 'Nobody has asked.');
    await goTo(app, '/home');
    await expect(main(app)).toContainText('Welcome to Botticelli');
    await goTo(app, '/setup');
    await expect(status(app)).toHaveText([
      'Nobody has looked.',
      'Nobody has asked.',
    ]);
  },
);

// ------------------------------------------------------------------ updates

const NEWS = 'Botticelli 99.0.0 is available.';

test(
  'updates are looked for when somebody asks',
  {
    annotation: covers(
      'settings/updates/asked',
      'settings/updates/failed',
      'settings/updates/switch',
    ),
  },
  async ({ app }) => {
    await signIn(app);
    await expect(heading(app)).toHaveText('Set up Botticelli');
    await button(app, 'Check now').click();
    await expect(status(app)).toContainText('Could not check for updates:');
    const { currentVersion } = await ask<{ currentVersion: string }>(
      app,
      'updates:status',
      undefined,
    );
    publish(app, currentVersion);
    await button(app, 'Check now').click();
    await expect(main(app)).toContainText(
      `Botticelli ${currentVersion} is the latest version.`,
    );
    publish(app, '99.0.0');
    await button(app, 'Check now').click();
    await expect(main(app)).toContainText(
      `${NEWS} You have ${currentVersion}.`,
    );

    // the switch is stored for the next start
    const toggle = field(app, 'Check for updates when Botticelli starts');
    const stored = (): unknown =>
      JSON.parse(
        fs.readFileSync(path.join(app.userData, 'preferences.json'), 'utf8'),
      );
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    await expect(toggle).toBeChecked();
    expect(stored()).toEqual({ checkForUpdates: true });
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    expect(stored()).toEqual({ checkForUpdates: false });
  },
);

test(
  'a copy that cannot install an update opens the page of the new version',
  { annotation: covers('settings/updates/download-page') },
  async ({ app }) => {
    test.skip(process.platform === 'win32', 'Windows installs updates itself');
    publish(app, '99.0.0');
    await signIn(app);
    await button(app, 'Check now').click();
    await button(app, 'Open the download page').click();
    await expect
      .poll(() => app.noted().opened)
      .toEqual([
        'https://github.com/juancarlosfarah/botticelli/releases/tag/v99.0.0',
      ]);
  },
);

test.describe('a copy that can install updates', () => {
  test.use({ appOptions: INSTALLS_UPDATES });

  test(
    'an update is downloaded and installed when somebody asks for it',
    { annotation: covers('settings/updates/install') },
    async ({ app }) => {
      await pretendToUpdate(app);
      publish(app, '99.0.0');
      await signIn(app);
      await button(app, 'Check now').click();
      await button(app, 'What is new').click();
      await expect
        .poll(() => app.noted().opened)
        .toEqual([
          'https://github.com/juancarlosfarah/botticelli/releases/tag/v99.0.0',
        ]);
      expect(await asked(app)).toEqual([]);
      await button(app, 'Download the update').click();
      await expect.poll(() => asked(app)).toEqual(['download']);
      await happens(app, 'download-progress', { percent: 41.7 });
      await expect(main(app)).toContainText('Downloading Botticelli 99.0.0…');
      await expect(main(app).getByRole('progressbar')).toHaveAttribute(
        'aria-valuenow',
        '41',
      );
      // it goes on while somebody works on another page
      await goTo(app, '/home');
      await expect(main(app)).toContainText('Downloading Botticelli 99.0.0…');
      await happens(app, 'update-downloaded', { version: '99.0.0' });
      await expect(main(app)).toContainText('Botticelli 99.0.0 is ready.');
      await button(app, 'Restart and install').click();
      await expect.poll(() => asked(app)).toEqual(['download', 'install']);
    },
  );

  test(
    'an update that cannot be fetched or installed: the page says why, and one can try again',
    { annotation: covers('settings/updates/not-installed') },
    async ({ app }) => {
      await pretendToUpdate(app);
      publish(app, '99.0.0');
      await signIn(app);
      await button(app, 'Check now').click();
      const problem = main(app).getByText('There is no room.');
      for (const [channel, name, request] of [
        ['updates:get', 'Download the update', 'download'],
        ['updates:install', 'Restart and install', 'install'],
      ]) {
        const allow = await refuse(app, channel, 'There is no room.');
        await button(app, name).click();
        await expect(problem).toBeVisible();
        await allow();
        await button(app, name).click();
        await expect(problem).toBeHidden();
        await expect.poll(() => asked(app)).toContain(request);
        await happens(app, 'update-downloaded', { version: '99.0.0' });
      }
    },
  );
});

test.describe('an AppImage', () => {
  test.use({ appOptions: { appImage: true } });

  test(
    'starts again as the version that it was replaced by',
    { annotation: covers('settings/updates/app-image') },
    async ({ app }) => {
      test.skip(process.platform !== 'linux', 'AppImages are for Linux.');
      const started = app.file('started');
      const next = app.appImage(started);
      const name = 'Botticelli-99.0.0.AppImage';
      const sha512 = createHash('sha512').update(next).digest('base64');
      app.files.content.set(`/updates/${name}`, next);
      app.files.content.set(
        '/updates/latest-linux.yml',
        JSON.stringify({
          version: '99.0.0',
          files: [{ url: name, sha512, size: next.length }],
          path: name,
          sha512,
          releaseDate: '2026-12-24T00:00:00.000Z',
        }),
      );
      fs.writeFileSync(app.file('App.AppImage'), 'the version until now');
      await signIn(app);
      await button(app, 'Check now').click();
      await button(app, 'Download the update').click();
      await expect(main(app)).toContainText('Botticelli 99.0.0 is ready.');
      // it is still closing its database when the new version starts
      await app.slowDisk(3_000);
      await button(app, 'Restart and install').click();
      await expect.poll(() => fs.existsSync(started)).toBe(true);
      try {
        await expect
          .poll(() => app.process.exitCode, { timeout: 30_000 })
          .toBe(0);
        const starts = (): number => app.log.split('app is ready').length - 1;
        await expect.poll(starts).toBe(2);
        expect(app.log).not.toContain('Botticelli is running already');
      } finally {
        // it says nothing if the new version has ended already
        spawnSync('kill', ['-9', fs.readFileSync(started, 'utf8').trim()]);
      }
    },
  );
});

test.describe('checking for updates at the start', () => {
  const settings = { updateCheckMs: 1_000 };

  test.describe('turned on', () => {
    test.use({
      appOptions: {
        settings,
        userData: { 'preferences.json': '{}' },
        files: newsOf('99.0.0'),
      },
    });
    test(
      'the home page tells researchers about a new version, and nobody else',
      {
        annotation: covers(
          'settings/updates/on-start',
          'settings/updates/participants',
        ),
      },
      async ({ app }) => {
        await prepare(app, shortInterview());
        await expect
          .poll(async () => {
            const { state } = await ask<{ state: { status: string } }>(
              app,
              'updates:status',
              undefined,
            );
            return state.status;
          })
          .toBe('available');
        await goTo(app, '/home');
        await expect(main(app)).toContainText(NEWS);
        await app.page.goBack();
        await (
          await interactionLink(app, 'Robin Example', 'Interview 1', 'Start')
        ).click();
        await expect(
          app.page.getByRole('button', { name: 'Start' }),
        ).toBeVisible();
        await expect(app.page.getByText(NEWS)).toHaveCount(0);
      },
    );
  });

  for (const [title, content, checks] of [
    ['turned off', '{"checkForUpdates":false}', false],
    ['with a damaged file of preferences', '{"checkForUp', true],
  ] as const) {
    test.describe(title, () => {
      test.use({
        appOptions: { settings, userData: { 'preferences.json': content } },
      });
      test(
        checks ? 'it checks, as at first' : 'it does not check',
        {
          annotation: covers(
            checks
              ? 'settings/updates/damaged-preferences'
              : 'settings/updates/turned-off',
          ),
        },
        async ({ app }) => {
          await new Promise((go) => setTimeout(go, 2_000));
          expect(app.files.asked.length > 0).toBe(checks);
        },
      );
    });
  }
});
