// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Locator } from '@playwright/test';
import type { ServerResponse } from 'http';
import { setTimeout as wait } from 'timers/promises';

import { App } from '../app/app';
import { enter, messageBox, reply, say } from '../app/chat';
import { main } from '../app/pages';
import { prepare } from '../app/prepare';
import { goTo, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import { translations } from '../checks/translations';
import { oneInteraction, shortInterview } from '../experiments/plan';
import { covers } from '../matrix/matrix';
import { Files } from '../model/files';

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

    expect(flat.filter(({ label }) => /^(Quit|Exit)$/.test(label))).toEqual([
      { label: ON_MAC ? 'Quit' : 'Exit', role: 'quit' },
    ]);
    // closing and quitting are not the same on a Mac
    const [{ entries: file }] = menu.filter(({ label }) => label === 'File');
    expect(file).toEqual([
      ON_MAC
        ? { label: 'Close', role: 'close' }
        : { label: 'Exit', role: 'quit' },
    ]);

    // nothing that would do nothing on this system
    const [{ entries: ofWindow }] = menu.filter(
      ({ label }) => label === 'Window',
    );
    expect(ofWindow?.map(({ label }) => label)).toEqual(
      ON_MAC ? ['Minimize', 'Zoom', 'Front'] : ['Minimize', 'Close'],
    );

    // Whoever is in the middle of an interview should not end up at the login
    // page by accident: loading the page again has no shortcut, neither by the
    // name of a role nor by one of its own.
    for (const label of ['Reload', 'Force Reload']) {
      expect(flat).toContainEqual({ label });
      await app.page.evaluate(() => Object.assign(window, { isOld: true }));
      const loaded = app.page.waitForEvent('load');
      await choose(app, 'View', label);
      await loaded;
      expect(await app.page.evaluate(() => 'isOld' in window)).toBe(false);
    }

    await choose(app, 'Help', 'Learn More');
    await expect
      .poll(() => app.noted().opened)
      .toEqual([expect.stringMatching(/botticelli/i)]);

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

    // these shortcuts of the menu get through, and the one for loading the
    // page again does not
    await app.page.evaluate(() => {
      const pressed: string[] = [];
      Object.assign(window, { pressed });
      window.addEventListener('keydown', ({ code }) => pressed.push(code));
    });
    // in the main process, because Playwright's keys do not pass through it
    await app.electron.evaluate(({ BrowserWindow }) => {
      const { webContents } = BrowserWindow.getAllWindows()[0];
      for (const keyCode of ['-', '=', 'R', '0']) {
        const key = { keyCode, modifiers: ['control' as const] };
        if (keyCode === '=')
          Object.assign(key, { modifiers: ['control', 'shift'] });
        webContents.sendInputEvent({ type: 'keyDown', ...key });
        webContents.sendInputEvent({ type: 'keyUp', ...key });
      }
    });
    await expect
      .poll(() =>
        app.page.evaluate(
          () => (window as unknown as { pressed: string[] }).pressed,
        ),
      )
      .toEqual(['Minus', 'Equal', 'Digit0']);
    await choose(app, 'View', 'Reset Zoom');

    // the developer tools are for those who develop the app
    expect(namesIn(menu)).not.toContain('Toggle Developer Tools');
  },
);

test.describe('a copy that runs from the source code', () => {
  test.use({
    appOptions: {
      installed: false,
      // where Electron's tools for developers come from
      settings: { expectedHosts: ['clients2.google.com'] },
    },
  });
  test(
    'has the entry for the developer tools',
    { annotation: covers('window/menu/developer-tools') },
    async ({ app }) => {
      const [{ entries }] = (await menuOf(app)).filter(
        ({ label }) => label === 'View',
      );
      expect(entries?.slice(0, 3)).toEqual([
        { label: 'Reload', role: 'reload' },
        { label: 'Force Reload', role: 'forcereload' },
        { label: 'Toggle Developer Tools', role: 'toggledevtools' },
      ]);
      // others would come from the internet, and the app goes on without them
      await expect.poll(() => app.log).toMatch(/An error occurred: .+/);
    },
  );
});

test(
  'while it is being developed, the app shows the page of the development server',
  { annotation: covers('window/frame/development') },
  async () => {
    const page = '<!doctype html><div id="root"><h1>From the server</h1></div>';
    const server = await Files.start({ '/': page });
    const app = await App.start({
      installed: false,
      env: { ELECTRON_RENDERER_URL: server.url },
      settings: { expectedHosts: ['clients2.google.com'] },
    });
    try {
      await expect(app.page.getByRole('heading')).toHaveText('From the server');
      // the log says why the window is empty
      await server.stop();
      await app.reload().catch(() => undefined);
      await expect
        .poll(() => app.log)
        .toMatch(/\[LOAD FAIL\] Code -\d+ on http:.*ERR_CONNECTION_REFUSED/);
    } finally {
      await app.dispose();
    }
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
    expect(new Set(same)).toEqual(
      // the names of the languages and, on a Mac, the app's own name and a
      // word that is the same in both
      new Set(['English', 'Français', ...(ON_MAC ? [english[0], 'Zoom'] : [])]),
    );

    // there is a second way to choose, and the two know of each other
    const select = main(app).getByRole('combobox');
    await expect(select).toHaveText('Français');
    await select.click();
    await app.page.getByRole('option', { name: 'English' }).click();
    await expect(heading).toHaveText('Settings');
    await expect
      .poll(async () => (await menuOf(app)).map(({ label }) => label))
      .toContain('File');
    await choose(app, 'Language', 'Français');
    await expect(heading).toHaveText('Paramètres');
  },
);

test(
  'a language chosen before anybody has signed in',
  { annotation: covers('settings/language/signed-out') },
  async ({ app }) => {
    await choose(app, 'Language', 'Français');
    await expect(
      app.page.getByRole('button', { name: 'Connexion' }),
    ).toBeVisible();
    // it is nobody's choice yet
    expect(await app.database.all('SELECT * FROM setting')).toEqual([]);
    await signIn(app);
    await goTo(app, '/settings');
    await expect(main(app).getByRole('heading', { level: 2 })).toHaveText(
      'Paramètres',
    );
    expect(await app.takeErrors()).toEqual([]);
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
    // there is a second one next to the message box
    await expect(named('button', FR.Done)).toHaveCount(2);
    await done.click();
    await expect(page.getByText('Et le retour ?')).toBeVisible();
    await say(app, 'Froid.');
    await expect(page.getByRole('alert')).toContainText('terminé');
    await done.click();
    await expect(page.getByText('Avez-vous eu froid ?')).toBeVisible();
    await expect(page.getByText(FR['Not At All'])).toBeVisible();
    await expect(page.getByText(FR['Very Strongly'])).toBeVisible();
    await expect(named('button', FR.Submit)).toBeVisible();

    // a language chosen in the menu now shows at once, too
    await choose(app, 'Langue', 'English');
    await expect(page.getByText('Not At All')).toBeVisible();
    await expect(named('button', 'Submit')).toBeVisible();
    await choose(app, 'Language', 'Français');
    await expect(named('button', FR.Submit)).toBeVisible();

    // the pages of the researcher are still in the language they were in
    await page.getByRole('link').first().click();
    await expect(
      page.locator('.Sidebar').getByRole('menuitem', { name: FR.Home }),
    ).toBeVisible();
  },
);

test(
  'closing the window in the middle of an interview',
  { annotation: covers('window/frame/closed') },
  async ({ app }) => {
    await enter(app, await prepare(app, shortInterview()));
    await reply(app, 'It was quiet.');
    await messageBox(app).fill('And then');
    const close = (): Promise<unknown> =>
      app.electron.evaluate(({ BrowserWindow }) =>
        setTimeout(() => BrowserWindow.getAllWindows()[0].close()),
      );
    if (!ON_MAC) {
      await Promise.all([app.electron.waitForEvent('close'), close()]);
      expect(app.process.exitCode).toBe(0);
      return;
    }
    await close();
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
    expect(titles).toEqual(['Botticelli']);
  },
);

/** Starts a second copy, which has to end. */
async function startSecond(app: App): Promise<void> {
  const second = app.startOnItsOwn();
  const ended = new Promise((go) => second.once('close', go));
  try {
    await expect.poll(() => second.exitCode, { timeout: 30_000 }).toBe(0);
  } finally {
    second.kill('SIGKILL');
    await ended;
  }
}

test(
  'starting the app twice',
  { annotation: covers('window/frame/second-copy') },
  async ({ app }) => {
    await signIn(app);
    /** Starts a second copy, and looks at the windows of the first. */
    const startAgain = async (): Promise<unknown> => {
      await startSecond(app);
      return app.electron.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().map((window) => ({
          title: window.getTitle(),
          isVisible: window.isVisible(),
        })),
      );
    };
    await app.electron.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].hide(),
    );
    expect(await startAgain()).toEqual([
      { title: 'Botticelli', isVisible: true },
    ]);
    await app.electron.evaluate(({ BrowserWindow }) => {
      const [window] = BrowserWindow.getAllWindows();
      window.hide();
      // as if it was: not every computer can really do it in a test
      window.isMinimized = (): boolean => true;
      window.restore = (): void => window.setTitle('Restored');
    });
    expect(await startAgain()).toEqual([
      { title: 'Restored', isVisible: true },
    ]);
  },
);

test(
  'the window does not wait for its page, and is shown only once',
  { annotation: covers('window/frame/slow') },
  async () => {
    const page = '<!doctype html><div id="root"><h1>At last</h1></div>';
    const server = await Files.start();
    const app = await App.prepare({
      installed: false,
      env: { ELECTRON_RENDERER_URL: server.url },
      settings: { expectedHosts: ['clients2.google.com'] },
    });
    let shownBefore = 0;
    // the page comes once the window is there, or after a long time without one
    const send = async (answer: ServerResponse): Promise<void> => {
      for (let ms = 0; ms < 30_000 && !shownBefore; ms += 100) {
        await wait(100);
        shownBefore = app.noted().shown.length;
      }
      answer.end(page);
    };
    server.content.set('/', (answer) => void send(answer));
    try {
      await app.open();
      await expect(app.page.getByRole('heading')).toHaveText('At last');
      expect(shownBefore).toBe(1);
      expect(app.noted().shown).toHaveLength(1);
    } finally {
      await app.dispose();
      await server.stop();
    }
  },
);

test(
  'a window that is closed right after the start stays closed',
  { annotation: covers('window/frame/closed-at-once') },
  async ({ app }) => {
    test.skip(!ON_MAC, 'Elsewhere, closing the window ends the app.');
    const window = (what: 'close' | 'isVisible'): Promise<unknown> =>
      app.electron.evaluate(
        ({ BrowserWindow }, name) => BrowserWindow.getAllWindows()[0][name](),
        what,
      );
    await window('close');
    await expect.poll(() => window('isVisible')).toBe(false);
    await app.page.waitForTimeout(3_500);
    expect(await window('isVisible')).toBe(false);
  },
);

test(
  'the page comes back if it crashes',
  {
    annotation: covers(
      'window/frame/crash',
      'window/frame/crash-loop',
      'window/frame/crash-again',
    ),
  },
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

    // until somebody starts the app again, because the window is empty
    await startSecond(app);
    await expect.poll(works).toContain('It was quiet.');
    expect(crashes()).toBe(2);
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
    await expect
      .poll(() => app.noted().opened)
      .toEqual(['https://example.org/window', 'https://example.org/page']);
    // the log says that something was refused, but not what
    await expect.poll(() => app.log).toContain('did not open a http: link');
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
