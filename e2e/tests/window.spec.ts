// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Locator } from '@playwright/test';
import { setTimeout as wait } from 'timers/promises';

import type { App } from '../app/app';
import { enter, messageBox, reply, say } from '../app/chat';
import { main } from '../app/pages';
import { prepare } from '../app/prepare';
import { goTo, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import { translations } from '../checks/translations';
import { oneInteraction, shortInterview } from '../experiments/plan';
import { covers, knownBug } from '../matrix/matrix';

/** The app's window and its menu, and what is kept out of them. */

const ON_MAC = process.platform === 'darwin';

type Entry = { label: string; role?: string; entries?: Entry[] };

const menuOf = (app: App): Promise<Entry[]> =>
  app.electron.evaluate(({ Menu }) => {
    const read = (menu: Electron.Menu | null): Entry[] =>
      (menu?.items ?? [])
        .filter(({ type }) => type !== 'separator')
        .map(({ label, role, submenu }) => ({
          label,
          ...(role ? { role: String(role).toLowerCase() } : {}),
          ...(submenu ? { entries: read(submenu) } : {}),
        }));
    return read(Menu.getApplicationMenu());
  });

/** Chooses an entry of the menu, by the names on the way to it. */
const choose = (app: App, ...labels: string[]): Promise<void> =>
  app.electron.evaluate(({ BrowserWindow, Menu }, names) => {
    let menu = Menu.getApplicationMenu();
    let item: Electron.MenuItem | undefined;
    for (const name of names) {
      item = menu?.items.find(({ label }) => label === name);
      if (!item) throw new Error(`the menu has no "${name}"`);
      menu = item.submenu ?? null;
    }
    const [window] = BrowserWindow.getAllWindows();
    item?.click({}, window, window.webContents);
  }, labels);

const namesIn = (entries: Entry[]): string[] =>
  entries.flatMap(({ label, entries: inside = [] }) => [
    label,
    ...namesIn(inside),
  ]);

/** What each entry should do, as Electron calls it. */
const ROLES: Record<string, string> = {
  About: 'about',
  Hide: 'hide',
  'Hide Others': 'hideothers',
  Unhide: 'unhide',
  Undo: 'undo',
  Redo: 'redo',
  Cut: 'cut',
  Copy: 'copy',
  Paste: 'paste',
  'Paste and Match Style': 'pasteandmatchstyle',
  Delete: 'delete',
  'Select All': 'selectall',
  'Start Speaking': 'startspeaking',
  'Stop Speaking': 'stopspeaking',
  Reload: 'reload',
  'Force Reload': 'forcereload',
  'Reset Zoom': 'resetzoom',
  'Zoom In': 'zoomin',
  'Zoom Out': 'zoomout',
  'Toggle Fullscreen': 'togglefullscreen',
  Minimize: 'minimize',
  Zoom: 'zoom',
  Front: 'front',
};

test(
  'the entries of the menu do what they say',
  {
    annotation: covers(
      'window/menu/normal',
      'window/menu/quit',
      'window/menu/help',
      'window/menu/developer-tools',
      'window/menu/zoom',
    ),
  },
  async ({ app }) => {
    const menu = await menuOf(app);
    const name = await app.electron.evaluate(({ app: own }) => own.name);
    expect(menu.map(({ label }) => label)).toEqual([
      ...(ON_MAC ? [name] : []),
      'File',
      'Edit',
      'View',
      'Language',
      'Window',
      'Help',
    ]);
    const all = menu.flatMap(({ entries = [] }) => entries);
    const flat = [...all, ...all.flatMap(({ entries = [] }) => entries)];
    for (const [label, role] of Object.entries(ROLES)) {
      const found = flat.filter((entry) => entry.label === label);
      // some are on a Mac only
      if (found.length) expect(found, label).toEqual([{ label, role }]);
    }

    const quitting = flat.filter(({ label }) => /^(Quit|Exit)$/.test(label));
    const rightly = (): void =>
      expect(new Set(quitting.map(({ role }) => role))).toEqual(
        new Set(['quit']),
      );
    if (ON_MAC) await knownBug('menu-says-something-else', rightly);
    else rightly();

    await choose(app, 'Help', 'Learn More');
    await expect.poll(() => app.noted().opened).toHaveLength(1);
    expect(app.noted().opened[0]).toMatch(/botticelli/i);

    const inPage = <T>(
      what: (contents: Electron.WebContents) => T,
    ): Promise<T> =>
      app.electron.evaluate(
        ({ BrowserWindow }, source) =>
          // eslint-disable-next-line no-eval
          eval(source)(BrowserWindow.getAllWindows()[0].webContents),
        String(what),
      );
    await choose(app, 'View', 'Zoom In');
    await expect.poll(() => inPage((page) => page.zoomLevel)).toBe(0.5);
    await choose(app, 'View', 'Reset Zoom');
    await expect.poll(() => inPage((page) => page.zoomLevel)).toBe(0);
    await choose(app, 'View', 'Zoom Out');
    await expect.poll(() => inPage((page) => page.zoomLevel)).toBe(-0.5);
    await choose(app, 'View', 'Reset Zoom');

    // the developer tools are for those who develop the app: an entry that
    // does nothing should not be there
    await knownBug('menu-says-something-else', async () => {
      const label = 'Toggle Developer Tools';
      if (!flat.some((entry) => entry.label === label)) return;
      await choose(app, 'View', label);
      await expect
        .poll(() => inPage((page) => page.isDevToolsOpened()), {
          timeout: 1_000,
        })
        .toBe(true);
    });
  },
);

test(
  'a language chosen in the menu',
  {
    annotation: covers(
      'window/menu/language',
      'window/menu/language-again',
      'window/menu/translated',
      'channels/languageSignal/normal',
    ),
  },
  async ({ app }) => {
    const heading = main(app).getByRole('heading', { level: 2 });
    await signIn(app);
    await goTo(app, '/settings');
    await expect(heading).toHaveText('Settings');
    const english = namesIn(await menuOf(app));
    await choose(app, 'Language', 'Français');
    await expect(heading).toHaveText('Paramètres');
    const french = await menuOf(app);
    expect(french.map(({ label }) => label).slice(-6)).toEqual([
      'Fichier',
      'Éditer',
      'Vue',
      'Langue',
      'Fenêtre',
      'Aide',
    ]);
    const same = namesIn(french).filter((label) => english.includes(label));
    const everything = (): void =>
      expect(new Set(same)).toEqual(
        // the app's own name, the names of the languages, and a word that is
        // the same in both
        new Set([
          ...(ON_MAC ? [english[0]] : []),
          'English',
          'Français',
          'Zoom',
        ]),
      );
    if (ON_MAC) await knownBug('untranslated-texts', everything);
    else everything();

    // there is a second way to choose, and the two know of each other
    const select = main(app).getByRole('combobox');
    await expect(select).toHaveText('Français');
    await select.click();
    await app.page.getByRole('option', { name: 'English' }).click();
    await expect(heading).toHaveText('Settings');
    await knownBug('language-forgotten', async () =>
      expect((await menuOf(app)).map(({ label }) => label)).toContain('File'),
    );
    const [language] = (await menuOf(app)).filter(({ label }) =>
      /^Lang/.test(label),
    );
    await choose(app, language.label, 'Français');
    await knownBug('language-forgotten', () =>
      expect(heading).toHaveText('Paramètres', { timeout: 2_000 }),
    );
  },
);

test(
  'an interview in French',
  {
    annotation: covers(
      'settings/language/interview',
      'settings/language/afterwards',
      'settings/language/meanwhile',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    const FR = translations('fr');
    const named = (role: 'button' | 'link', name: string): Locator =>
      page.getByRole(role, { name, exact: true });
    const onlyInEnglish = (name: string): Promise<void> =>
      knownBug('untranslated-texts', () =>
        expect(named('button', name)).toBeHidden({ timeout: 500 }),
      );
    await prepare(
      app,
      oneInteraction(
        { cue: 'Comment était votre promenade ?', replies: 1 },
        { cue: 'Et le retour ?', replies: 1, replyLimit: 1 },
        { cue: 'Avez-vous eu froid ?', inputType: 'scale' },
      ),
    );
    await choose(app, 'Language', 'Français');
    await named('link', FR.Start).click();
    await named('button', FR.Start).click();
    await expect(messageBox(app)).toHaveAttribute(
      'placeholder',
      FR['Type something here…'],
    );
    await say(app, 'Très calme.');
    await expect(page.getByText('Vous', { exact: true })).toBeVisible();
    const done = page.getByRole('alert').getByRole('button', { name: FR.Done });
    await expect(done).toBeVisible();
    await onlyInEnglish('Done');
    await done.click();
    await expect(page.getByText('Et le retour ?')).toBeVisible();
    await say(app, 'Froid.');
    await expect(page.getByRole('alert')).toContainText('terminé');
    await done.click();
    await expect(page.getByText('Avez-vous eu froid ?')).toBeVisible();
    await expect(page.getByText(FR['Not At All'])).toBeVisible();
    await expect(page.getByText(FR['Very Strongly'])).toBeVisible();
    await onlyInEnglish('Submit');

    // a language chosen in the menu now shows at once, too
    const other = async (name: string, cue: string): Promise<void> => {
      await choose(app, 'Langue', name);
      await expect(page.getByText(cue)).toBeVisible({ timeout: 2_000 });
    };
    await knownBug('language-forgotten', () => other('English', 'Not At All'));

    // the pages of the researcher are still in the language they were in
    await page.getByRole('link').first().click();
    await expect(page.locator('.Sidebar')).toBeVisible();
    await knownBug('language-forgotten', () =>
      expect(
        page.locator('.Sidebar').getByRole('menuitem', { name: FR.Home }),
      ).toBeVisible({ timeout: 2_000 }),
    );
  },
);

test(
  'closing the window in the middle of an interview',
  { annotation: covers('window/frame/closed') },
  async ({ app }) => {
    await enter(app, await prepare(app, shortInterview()));
    await reply(app, 'It was quiet.');
    await messageBox(app).fill('And then');
    const ended = app.electron.waitForEvent('close').then(() => 'ended');
    await app.electron.evaluate(({ BrowserWindow }) =>
      setTimeout(() => BrowserWindow.getAllWindows()[0].close()),
    );
    if (!ON_MAC) {
      expect(await ended).toBe('ended');
      expect(app.process.exitCode).toBe(0);
      return;
    }
    const isVisible = (): Promise<boolean> =>
      app.electron.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].isVisible(),
      );
    await expect.poll(isVisible).toBe(false);
    // a click on the app's icon brings it back as it was
    await app.electron.evaluate(({ app: own }) => own.emit('activate'));
    await expect.poll(isVisible).toBe(true);
    await expect(messageBox(app)).toHaveValue('And then');
    await say(app, 'And then it rained.');
    await expect.poll(() => app.model.chats.length).toBe(2);
  },
);

test(
  'quitting the app while it cleans up its memory',
  { annotation: covers('window/frame/quit') },
  async ({ app }) => {
    await signIn(app);
    await app.electron.evaluate(({ app: own }) => {
      const { appRequire } = (
        globalThis as unknown as {
          __botticelliE2E: { appRequire: NodeRequire };
        }
      ).__botticelliE2E;
      appRequire('v8').setFlagsFromString('--expose-gc');
      const cleanUp = appRequire('vm').runInNewContext('gc');
      // until its very end, it is done with requests like those to a provider
      const goOn = (): void => {
        const { signal } = new AbortController();
        (globalThis as { last?: Request }).last = new Request(
          'http://127.0.0.1/',
          { signal },
        );
        cleanUp({ execution: 'async' });
        setImmediate(goOn);
      };
      own.on('quit', goOn);
    });
    const ended = app.close().then(() => 'ended', String);
    try {
      expect(
        await Promise.race([ended, wait(20_000).then(() => 'still runs')]),
      ).toBe('ended');
    } finally {
      // it does not answer any more
      if (app.isRunning) process.kill(app.pid, 'SIGKILL');
      await ended;
    }
  },
);

test(
  'the window has the name of the app',
  { annotation: covers('window/frame/name') },
  async ({ sharedApp: app }) => {
    const titles = await app.electron.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((window) => window.getTitle()),
    );
    await knownBug('window-called-electron', () =>
      expect(titles).toEqual(['Botticelli']),
    );
  },
);

test(
  'starting the app twice',
  { annotation: covers('window/frame/second-copy') },
  async ({ app }) => {
    await signIn(app);
    await app.electron.evaluate(({ BrowserWindow }) => {
      const [window] = BrowserWindow.getAllWindows();
      window.hide();
      // as if it was: not every computer can really do it in a test
      window.isMinimized = (): boolean => true;
      window.restore = (): void => window.setTitle('Restored');
    });
    const second = app.startOnItsOwn();
    const ended = new Promise((go) => second.once('close', go));
    try {
      await expect.poll(() => second.exitCode).toBe(0);
      expect(
        await app.electron.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows().map((window) => ({
            title: window.getTitle(),
            isVisible: window.isVisible(),
          })),
        ),
      ).toEqual([{ title: 'Restored', isVisible: true }]);
    } finally {
      second.kill('SIGKILL');
      await ended;
    }
  },
);

test(
  'the page comes back if it crashes',
  { annotation: covers('window/frame/crash', 'window/frame/crash-loop') },
  async ({ app }) => {
    await enter(app, await prepare(app, shortInterview()));
    await reply(app, 'It was quiet.');
    const crash = (): Promise<void> =>
      app.electron.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer(),
      );
    const crashes = (): number =>
      app.log.split('[WINDOW] the page has ended').length - 1;
    const crashed = app.page.waitForEvent('crash');
    await crash();
    await crashed;
    const works = (): Promise<string> =>
      app.electron.evaluate(({ BrowserWindow }) =>
        Promise.race([
          BrowserWindow.getAllWindows()[0]
            .webContents.executeJavaScript('document.body.innerText')
            .catch(() => ''),
          new Promise<string>((go) => setTimeout(() => go(''), 500)),
        ]),
      );
    await expect.poll(works).toContain('It was quiet.');
    expect(crashes()).toBe(1);

    // but not if it crashes again at once
    await crash();
    await expect.poll(crashes).toBe(2);
    await new Promise((go) => setTimeout(go, 1_000));
    expect(await works()).toBe('');
  },
);

test(
  'only the app’s own page is in the window',
  {
    annotation: covers(
      'window/security/new-windows',
      'window/security/other-pages',
      'window/security/frames',
      'window/security/permissions',
      'window/security/system',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    await signIn(app);
    await goTo(app, '/settings');
    await expect(main(app)).toContainText('Settings');
    const address = page.url();
    const opened = await page.evaluate(() =>
      [
        'https://example.org/window',
        'http://example.org/plain',
        'file:///etc/hosts',
        'javascript:document.title="ran"',
        'about:blank',
      ].map((url) => window.open(url) === null),
    );
    expect(opened).toEqual(Array(5).fill(true));
    for (const url of [
      'https://example.org/page',
      'http://example.org/plain',
      'file:///etc/hosts',
      `${address.split('#')[0]}.html`,
    ]) {
      await page.evaluate((target) => {
        window.location.href = target;
      }, url);
      await page.waitForTimeout(100);
      expect(page.url()).toBe(address);
    }
    expect(app.noted().opened).toEqual([
      'https://example.org/window',
      'https://example.org/page',
    ]);
    // the log says that something was refused, but not what
    expect(app.log).toContain('did not open a http: link');
    expect(app.log).not.toContain('example.org');
    expect(
      await app.electron.evaluate(
        ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
      ),
    ).toBe(1);

    // our own microphone would not ask the app; Chromium's does, but should
    // not be used on somebody's Mac (see app/microphone.ts)
    const isAsked = process.platform !== 'darwin' || Boolean(process.env.CI);
    const inside = await page.evaluate(async (isAsked) => {
      const add = async (
        kind: string,
        src: string,
      ): Promise<string | undefined> => {
        const element = document.body.appendChild(
          Object.assign(document.createElement(kind), { src }),
        ) as HTMLIFrameElement;
        await new Promise((go) => setTimeout(go, 300));
        try {
          return element.contentDocument?.body?.innerText;
        } catch (error) {
          return (error as Error).name;
        } finally {
          element.remove();
        }
      };
      const refusal = async (
        ask: () => Promise<unknown>,
      ): Promise<string | undefined> => {
        try {
          return String(await ask());
        } catch (error) {
          return (error as Error).name;
        }
      };
      return {
        webview: await add('webview', 'https://example.org/'),
        require: typeof (window as { require?: unknown }).require,
        process: typeof (window as { process?: unknown }).process,
        camera: await refusal(() =>
          navigator.mediaDevices.getUserMedia({ video: true }),
        ),
        both: await refusal(() =>
          navigator.mediaDevices.getUserMedia({ video: true, audio: true }),
        ),
        microphone: await refusal(async () => {
          const { getUserMedia } = isAsked
            ? MediaDevices.prototype
            : navigator.mediaDevices;
          const stream = await getUserMedia.call(navigator.mediaDevices, {
            audio: true,
          });
          const [track] = stream.getTracks();
          track.stop();
          return track.kind;
        }),
        notifications: await refusal(() => Notification.requestPermission()),
        location: await refusal(
          () =>
            new Promise((resolve, reject) =>
              navigator.geolocation.getCurrentPosition(resolve, ({ code }) =>
                reject(Object.assign(new Error(), { name: `denied ${code}` })),
              ),
            ),
        ),
        fetched: await refusal(() => fetch('https://example.org/')),
      };
    }, isAsked);
    expect(inside).toEqual({
      webview: undefined,
      require: 'undefined',
      process: 'undefined',
      camera: 'NotAllowedError',
      both: 'NotAllowedError',
      microphone: 'audio',
      notifications: 'denied',
      location: 'denied 1',
      fetched: 'TypeError',
    });
  },
);
