// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';

import { App, type AppOptions, makeTestFolder } from '../app/app';
import { expect, test } from '../app/test';
import { covers } from '../matrix/matrix';

/**
 * The computer that runs these tests may hold a real study's data in the
 * app's usual folders. These tests show that the app under test stops before
 * it touches anything outside its own folder. They use a second temporary
 * folder in place of the usual ones, never the real ones.
 */
let elsewhere: string;
test.beforeEach(() => {
  elsewhere = makeTestFolder();
  fs.rmSync(path.join(elsewhere, 'botticelli-e2e.marker'));
});

/**
 * Names, sizes and times of the files in a folder. Folders do not count:
 * Electron makes an empty one before any code runs, named after the tests'
 * own shell and not after the app. A link counts itself: Chromium makes some
 * that lead nowhere.
 */
const files = (folder: string): string[] =>
  fs
    .readdirSync(folder, { recursive: true })
    .map((name) => ({ name, stat: fs.lstatSync(path.join(folder, `${name}`)) }))
    .filter(({ stat }) => !stat.isDirectory())
    .map(({ name, stat }) => `${name} ${stat.size} ${stat.mtimeMs}`)
    .sort();

/** The guard ends the app at once, and says why. */
async function expectGuard(options: AppOptions, why: RegExp): Promise<void> {
  const { exitCode, said } = await App.refused(options);
  expect(said).toMatch(why);
  expect(exitCode).toBe(97);
}

test(
  'does not start in a folder that the tests did not make',
  { annotation: covers('safety/folders/no-marker') },
  async () => {
    const before = files(elsewhere);
    await expectGuard(
      { settings: { root: elsewhere } },
      /E2E GUARD: this is not a test folder/,
    );
    expect(files(elsewhere)).toEqual(before);
  },
);

test(
  'does not start with its usual folders',
  { annotation: covers('safety/folders/usual-folders') },
  async () => {
    const before = files(elsewhere);
    // what decides where each system keeps the app's data
    const variables: Partial<Record<NodeJS.Platform, string>> = {
      darwin: 'CFFIXED_USER_HOME',
      win32: 'APPDATA',
      linux: 'XDG_CONFIG_HOME',
    };
    const variable = variables[process.platform] as string;
    await expectGuard(
      { settings: { keepUsualFolders: true }, env: { [variable]: elsewhere } },
      // each system has another one that is checked first
      /E2E GUARD: the \w+ folder would be outside/,
    );
    // nor with another home folder, where the log would go
    await expectGuard(
      { env: { HOME: elsewhere, USERPROFILE: elsewhere } },
      /E2E GUARD: the home folder would be outside/,
    );
    expect(files(elsewhere)).toEqual(before);
  },
);

test(
  'stops before it opens another database',
  { annotation: covers('safety/folders/other-database') },
  async ({ app }) => {
    const file = path.join(elsewhere, 'database.sqlite');
    const ended = app.electron.waitForEvent('close');
    await app.electron
      .evaluate((_electron, name) => {
        const { appRequire } = (
          globalThis as unknown as {
            __botticelliE2E: { appRequire: NodeRequire };
          }
        ).__botticelliE2E;
        const { Database } = appRequire('sqlite3');
        return new Database(name);
      }, file)
      .catch(() => {});
    await ended;
    expect(app.process.exitCode).toBe(97);
    expect(fs.existsSync(file)).toBe(false);
  },
);

test(
  'keeps everything it writes in its own folder',
  { annotation: covers('safety/folders/normal') },
  async ({ app }) => {
    const folders = await app.electron.evaluate(({ app: electronApp }) => ({
      home: process.env.HOME ?? process.env.USERPROFILE,
      userData: electronApp.getPath('userData'),
      sessionData: electronApp.getPath('sessionData'),
      logs: electronApp.getPath('logs'),
      crashDumps: electronApp.getPath('crashDumps'),
      documents: electronApp.getPath('documents'),
      downloads: electronApp.getPath('downloads'),
      working: process.cwd(),
    }));
    for (const [name, folder] of Object.entries(folders)) {
      expect(path.relative(app.root, folder as string), name).not.toMatch(
        /^\.\.|^\w:/,
      );
    }
    // the files that hold what participants say are where they belong
    expect(files(app.userData).join()).toContain('database.sqlite');
    expect(app.log).toContain('Botticelli starting');
  },
);

test(
  'reaches no other computer',
  {
    annotation: covers(
      'safety/network/main-process',
      'safety/network/interface',
    ),
  },
  async () => {
    const app = await App.start();
    try {
      const fromMain = await app.electron.evaluate(async () =>
        Promise.all(
          ['https://main.example.org/', 'http://main.example.com/'].map((url) =>
            fetch(url).then(
              () => 'answered',
              () => 'refused',
            ),
          ),
        ),
      );
      expect(fromMain).toEqual(['refused', 'refused']);

      const fromPage = await app.page.evaluate(
        () =>
          new Promise((resolve) => {
            const image = new Image();
            image.onload = (): void => resolve('answered');
            image.onerror = (): void => resolve('refused');
            image.src = 'https://page.example.org/image.png';
          }),
      );
      expect(fromPage).toBe('refused');

      const { refused } = app.noted();
      expect(refused).toEqual(
        expect.arrayContaining(['main.example.org', 'main.example.com']),
      );
    } finally {
      await app.dispose();
    }
  },
);
