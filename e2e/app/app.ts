// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  type ElectronApplication,
  type Page,
  _electron,
} from '@playwright/test';
import { type ChildProcess, spawn } from 'child_process';
import { randomInt, randomUUID } from 'crypto';
import electronPath from 'electron';
import { once } from 'events';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { setTimeout as wait } from 'timers/promises';

import { Files } from '../model/files';
import { SimulatedModel } from '../model/simulatedModel';
import { deleteFolder } from './cleanUp';
import { Database } from './database';
import { filesIn } from './disk';
import { giveMicrophone } from './microphone';

const REPOSITORY = path.resolve(__dirname, '..', '..');
/** The instrumented build that `run.mjs` makes. */
const BUILD = path.join(REPOSITORY, 'e2e', '.build', 'out', 'main', 'index.js');
/** Where counts of what ran go, for the coverage report. */
const COVERAGE = path.join(
  process.env.E2E_RESULTS ?? path.join(REPOSITORY, 'e2e', '.results'),
  'coverage',
);

/** The app as its installers hold it, with the guard, packed by `run.mjs`. */
const PACKED = path.join(REPOSITORY, 'e2e', '.build', 'packed');
/** How long a request that has to work may take, on a slow computer too. */
export const PATIENCE_MS = 60_000;

/** Where the packed copy has its program, and where everything else. */
export function packedApp(): { program: string; resources: string } {
  const name = 'botticelli-e2e';
  // electron-builder makes the app's icon in a hidden folder beside it
  const folder = fs.existsSync(PACKED)
    ? fs
        .readdirSync(PACKED, { withFileTypes: true })
        .find((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    : undefined;
  if (!folder) {
    throw new Error('Pack the app first: node e2e/run.mjs --parts=build,pack');
  }
  const inside = path.join(PACKED, folder.name);
  if (process.platform === 'darwin') {
    const contents = path.join(inside, `${name}.app`, 'Contents');
    return {
      program: path.join(contents, 'MacOS', name),
      resources: path.join(contents, 'Resources'),
    };
  }
  const extension = process.platform === 'win32' ? '.exe' : '';
  return {
    program: path.join(inside, name + extension),
    resources: path.join(inside, 'resources'),
  };
}

export type AppOptions = {
  /** Use the packed copy, whose code is what a release would have. */
  packed?: boolean;
  /**
   * Behave as an installed copy (the default) or as one run from its source,
   * which keeps its database in the working folder.
   */
  installed?: boolean;
  /** Files to put in the user data folder before the app starts. */
  userData?: Record<string, string | Buffer>;
  /**
   * What voice input needs: its two programs, or those that are named, played
   * by `voiceTools.cjs`, and the model. Nothing is there if this is left out,
   * as in a new copy.
   */
  voice?: { programs?: boolean | string[]; model?: boolean };
  /**
   * On Linux: an AppImage, which `appImage` returns a new version of, instead
   * of a copy that was installed from a .deb file.
   */
  appImage?: boolean;
  /** On macOS and Linux: the app cannot write to its user data folder. */
  readOnly?: boolean;
  /** Files that can be downloaded from the start, by path. */
  files?: Record<string, string>;
  /** Entries of the app's `package.json`, such as how it was built. */
  manifest?: Record<string, unknown>;
  /** Settings of the bootstrap, which are described there. */
  settings?: {
    /** How long a provider may take, instead of five minutes. */
    providerTimeoutMs?: number;
    updateCheckMs?: number;
    /** A disk on which each change of the database takes this much longer. */
    slowDiskMs?: number;
    /** Hosts that the app may ask for in this test. It gets no answer. */
    expectedHosts?: string[];
    /**
     * Whether the system can encrypt keys. `none`, on Linux only: there is no
     * keyring, and the app has to find that out by itself.
     */
    secureStorage?: boolean | 'none';
    /** Whether the person lets the app use the microphone (macOS). */
    microphone?: boolean;
    /** Only for `live.spec.ts`: the host of a provider to really ask. */
    live?: string;
    /** Only for tests of the guard: leave the app its usual folders. */
    keepUsualFolders?: boolean;
    /** Only for tests of the guard: a folder that is not the test's. */
    root?: string;
  };
  /** Additional switches for Chromium. */
  args?: string[];
  env?: Record<string, string>;
};

type PreloadApi = {
  electron: {
    ipcRenderer: {
      send(channel: string, ...args: unknown[]): void;
      once(channel: string, listener: (...args: unknown[]) => void): void;
    };
  };
};

type E2EState = {
  dialogAnswers: unknown[];
  slowDiskMs: number;
  database: { exec(sql: string, done: (error: Error | null) => void): void };
  mostRows: number;
  saveCoverage(): void;
};
type WithState = { __botticelliE2E: E2EState };

type Noted = {
  /** When the app showed its window, in milliseconds. */
  shown: number[];
  refused: string[];
  opened: string[];
  dialogs: {
    kind: 'save' | 'open' | 'message' | 'error';
    options: Record<string, unknown>;
  }[];
  uncaught: string[];
};

/** How a program for voice input was called, and with which recording. */
type VoiceCall = {
  program: 'ffmpeg' | 'whisper-cli';
  args: string[];
  input: string;
  bytes: number;
  /** The first four bytes, which tell the kind of file. */
  begins: string;
  hash: string;
};

/** Environment variables that the app under test may see. */
function environment(
  root: string,
  extra: Record<string, string>,
): Record<string, string> {
  const kept = Object.entries(process.env).filter(
    ([name, value]) =>
      value !== undefined &&
      // a real key must never reach a test
      !/API_KEY|TOKEN|SECRET|PASSWORD/i.test(name) &&
      !/^(ELECTRON|NODE|npm|yarn)_/i.test(name),
  ) as [string, string][];
  const home = path.join(root, 'home');
  return {
    ...Object.fromEntries(kept),
    HOME: home,
    USERPROFILE: home,
    // the home folder of macOS's own functions
    CFFIXED_USER_HOME: home,
    XDG_CONFIG_HOME: path.join(home, '.config'),
    XDG_CACHE_HOME: path.join(home, '.cache'),
    APPDATA: path.join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    ...extra,
  };
}

/** A folder for one test, with everything that the app writes. */
export function makeTestFolder(): string {
  const root = fs.realpathSync(
    // the run's own folder, set and deleted by playwright.config.ts
    fs.mkdtempSync(path.join(process.env.E2E_FOLDERS ?? os.tmpdir(), 'test-')),
  );
  fs.writeFileSync(path.join(root, 'botticelli-e2e.marker'), '');
  for (const folder of ['home', 'work', 'shell', 'user-data', 'resources']) {
    fs.mkdirSync(path.join(root, folder));
  }
  for (const file of ['bootstrap.cjs', 'voiceTools.cjs']) {
    fs.copyFileSync(path.join(__dirname, file), path.join(root, 'shell', file));
  }
  return root;
}

/** The size of the model for voice input. */
export const MODEL_BYTES = 147_951_465;

/** A model as large as the real one, with nothing in it. */
export function placeModel(userData: string): void {
  const file = path.join(userData, 'models/ggml-base.bin');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '');
  fs.truncateSync(file, MODEL_BYTES);
}

/**
 * The app under test, with a folder and a simulated model of its own. It can
 * be closed, killed and started again, and keeps its data in between.
 */
export class App {
  electron!: ElectronApplication;
  page!: Page;
  /** The process that was started, still known after it has ended. */
  process!: ChildProcess;
  /** The number of the app's own process, to end it. */
  pid!: number;
  /** Errors that nothing in the interface caught. */
  readonly pageErrors: string[] = [];
  /** The process that draws the page has ended: nobody can ask it anything. */
  private pageCrashed = false;
  /** How many of the main process's errors `takeErrors` has returned. */
  private errorsTaken = 0;

  private constructor(
    readonly root: string,
    readonly model: SimulatedModel,
    /** What the app can download. */
    readonly files: Files,
    private readonly options: AppOptions,
  ) {}

  /** The app with its folder and its model, not running yet. */
  static async prepare(options: AppOptions): Promise<App> {
    const { userData, voice = {}, manifest } = options;
    const root = makeTestFolder();
    const files = await Files.start(options.files);
    const { version } = JSON.parse(
      fs.readFileSync(path.join(REPOSITORY, 'package.json'), 'utf8'),
    );
    const write = (
      file: string,
      content: string | Buffer,
      mode = 0o644,
    ): void => {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), content, { mode });
    };
    write(
      'shell/package.json',
      JSON.stringify({
        // not the app's own name, which also names folders and the keychain item
        name: 'botticelli-e2e',
        version,
        main: 'bootstrap.cjs',
        ...manifest,
      }),
    );
    write(
      'resources/app-update.yml',
      `provider: generic\nurl: ${files.url}/updates\n`,
    );
    if (process.platform === 'linux' && !options.appImage) {
      write('resources/package-type', 'deb');
    }
    if (voice.programs) {
      const extension = process.platform === 'win32' ? '.exe' : '';
      const programs = Array.isArray(voice.programs)
        ? voice.programs
        : ['ffmpeg', 'whisper-cli'];
      for (const program of programs) {
        write(`resources/bin/${program}${extension}`, '', 0o755);
      }
    }
    if (voice.model) placeModel(path.join(root, 'user-data'));
    // no test waits for the check for updates
    write('user-data/preferences.json', '{"checkForUpdates":false}');
    for (const [name, content] of Object.entries(userData ?? {})) {
      write(`user-data/${name}`, content);
    }
    if (options.readOnly) fs.chmodSync(path.join(root, 'user-data'), 0o555);
    return new App(root, await SimulatedModel.start(), files, options);
  }

  static async start(options: AppOptions = {}): Promise<App> {
    const app = await App.prepare(options);
    try {
      await app.open();
    } catch (error) {
      // why it did not start matters more than what goes wrong afterwards
      await app.dispose().catch((reason) => console.error(reason));
      throw error;
    }
    return app;
  }

  /**
   * Starts an app that should stop by itself at once, and returns how it did.
   * Playwright is not needed for that, and sometimes loses track of an app
   * that ends while it starts.
   */
  static async refused(
    options: AppOptions = {},
  ): Promise<{ exitCode: number | null; said: string; noted: Noted }> {
    const app = await App.prepare(options);
    try {
      const child = app.startOnItsOwn();
      let said = '';
      child.stderr?.on('data', (data) => (said += data));
      const [exitCode] = await once(child, 'close', {
        signal: AbortSignal.timeout(30_000),
      });
      return { exitCode, said, noted: app.noted() };
    } finally {
      await app.dispose();
    }
  }

  /** How the app is started on the test's folder. */
  private command(): {
    executablePath?: string;
    args: string[];
    cwd: string;
    env: Record<string, string>;
  } {
    const { packed, args = [], env = {}, settings } = this.options;
    const { installed = true } = this.options;
    const copy = packed ? packedApp() : undefined;
    return {
      // otherwise the Electron that is installed for development
      ...(copy && { executablePath: copy.program }),
      args: [
        ...(copy ? [] : [path.join(this.root, 'shell')]),
        // never the real microphone, even if a page gets past ours
        '--use-fake-device-for-media-stream',
        ...args,
      ],
      cwd: path.join(this.root, 'work'),
      env: environment(this.root, {
        ...(installed && !copy ? { ELECTRON_FORCE_IS_PACKAGED: 'true' } : {}),
        ...(this.options.appImage && { APPIMAGE: this.file('App.AppImage') }),
        ...env,
        BOTTICELLI_E2E: JSON.stringify({
          root: this.root,
          main: copy
            ? path.join(copy.resources, 'app', 'out', 'main', 'index.js')
            : BUILD,
          packed,
          readOnly: this.options.readOnly,
          model: this.model.url,
          files: this.files.url,
          coverage: COVERAGE,
          show: process.env.E2E_SHOW === '1',
          slowDiskMs: Number(process.env.E2E_SLOW_DISK ?? 0),
          stallMs: Number(process.env.E2E_STALLS ?? 0),
          ...settings,
        }),
      }),
    };
  }

  /**
   * A new version of the app as an AppImage: a script that starts the same app
   * on the test's folder. It leaves the number of its process in `file`.
   */
  appImage(file: string): string {
    const { args } = this.command();
    const start = [String(electronPath), '--no-sandbox', ...args];
    return [
      '#!/bin/sh',
      `echo $$ > '${file}'`,
      `exec ${start.map((word) => `'${word}'`).join(' ')}`,
      '',
    ].join('\n');
  }

  /** Starts the app on the test's folder, and waits for its window. */
  async open(): Promise<void> {
    await this.launch();
    this.page = await this.electron.firstWindow();
    this.pageCrashed = false;
    this.page.on('crash', () => (this.pageCrashed = true));
    this.page.on('pageerror', (error) =>
      this.pageErrors.push(error.stack ?? String(error)),
    );
    await this.page.waitForFunction(
      () => document.getElementById('root')?.childElementCount,
    );
    await giveMicrophone(this.page);
  }

  private async launch(): Promise<void> {
    fs.mkdirSync(COVERAGE, { recursive: true });
    this.electron = await _electron.launch(this.command());
    this.process = this.electron.process();
    this.pid = this.process.pid as number;
    // on Windows, that is a shell which has started the app
    this.pid = await this.electron.evaluate(() => process.pid);
  }

  /** Loads the page again. What ran in it until now still counts. */
  async reload(): Promise<void> {
    await this.savePageCoverage();
    await this.page.reload();
  }

  /**
   * Starts the app without Playwright: one that ends at once, or a second
   * copy while the first is running. Whoever does has to end it.
   */
  startOnItsOwn(): ChildProcess {
    const { args, cwd, env } = this.command();
    return spawn(
      electronPath as unknown as string,
      // as Playwright does
      process.platform === 'linux' ? ['--no-sandbox', ...args] : args,
      { cwd, env },
    );
  }

  /** Quits the app as a person would, and waits until it has ended. */
  async close(): Promise<void> {
    await this.savePageCoverage();
    await this.electron.close();
    const { exitCode, signalCode } = this.process;
    if (exitCode !== 0) {
      throw new Error(`the app did not end well: ${signalCode ?? exitCode}`);
    }
  }

  /**
   * Ends the app without any warning, like a crash or a power cut. This is
   * also how each test ends: quitting takes a busy computer much longer.
   */
  async kill(): Promise<void> {
    const saved = (async (): Promise<void> => {
      await this.savePageCoverage();
      await this.electron.evaluate(() =>
        (globalThis as unknown as WithState).__botticelliE2E.saveCoverage(),
      );
    })();
    try {
      await Promise.race([
        saved,
        wait(30_000, undefined, { ref: false }).then(() => {
          throw new Error('The app hangs: it has not answered for 30 seconds.');
        }),
      ]);
    } finally {
      // nobody waits for its answer any more
      saved.catch(() => undefined);
      const ended = this.electron.waitForEvent('close', { timeout: 0 });
      process.kill(this.pid, 'SIGKILL');
      await ended;
    }
  }

  /** Stops everything and deletes the test's folder, whatever went wrong. */
  async dispose(): Promise<void> {
    try {
      if (this.isRunning) await this.kill();
    } finally {
      await this.model.stop();
      await this.files.stop();
      // otherwise nobody can delete what is in it
      fs.chmodSync(this.userData, 0o755);
      deleteFolder(this.root);
    }
  }

  get isRunning(): boolean {
    // there is no process if the app did not even start
    const { exitCode, signalCode } = this.process ?? {};
    return exitCode === null && signalCode === null;
  }

  /** The path of a file in the test's own folder, outside the app's. */
  file(name: string): string {
    return path.join(this.root, 'work', name);
  }

  /** The user data folder of the app. */
  get userData(): string {
    return path.join(this.root, 'user-data');
  }

  /** The app's database, read without the app. */
  get database(): Database {
    return new Database(
      path.join(
        this.options.installed === false
          ? path.join(this.root, 'work')
          : this.userData,
        'database.sqlite',
      ),
    );
  }

  /**
   * Everything the app has logged so far. The log is in the home folder on
   * macOS, and in the user data folder on other systems.
   */
  get log(): string {
    return filesIn(this.root)
      .filter((file) => path.basename(file) === 'main.log')
      .map((file) => fs.readFileSync(path.join(this.root, file), 'utf8'))
      .join('\n');
  }

  /**
   * Sends a request to the main process as the interface does, through the
   * preload script, and says whether an answer came within `timeoutMs`.
   */
  send<Reply>(
    channel: string,
    params?: unknown,
    timeoutMs = PATIENCE_MS,
  ): Promise<{ answered: boolean; reply: Reply | null }> {
    return this.page.evaluate(
      ([name, payload, responseChannel, timeout]) =>
        new Promise<never>((resolve) => {
          const { ipcRenderer } = (window as unknown as PreloadApi).electron;
          ipcRenderer.once(responseChannel, (reply) =>
            resolve({ answered: true, reply } as never),
          );
          ipcRenderer.send(name, { params: payload, responseChannel });
          setTimeout(
            () => resolve({ answered: false, reply: null } as never),
            timeout,
          );
        }),
      [
        channel,
        params,
        // like the interface's own reply channels, but never the same twice
        `${channel}:response:${Date.now()}${randomInt(1e9)}`,
        timeoutMs,
      ] as const,
    );
  }

  /** The answer to a request, or `null` without one. */
  async request<Reply>(
    channel: string,
    params?: unknown,
    timeoutMs?: number,
  ): Promise<Reply | null> {
    return (await this.send<Reply>(channel, params, timeoutMs)).reply;
  }

  /**
   * What the bootstrap has noted since the app was first started: refused
   * addresses, opened links, dialogs and errors that nothing caught.
   */
  noted(): Noted {
    const noted: Noted = {
      shown: [],
      refused: [],
      opened: [],
      dialogs: [],
      uncaught: [],
    };
    const file = path.join(this.root, 'noted.jsonl');
    const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    for (const line of lines.split('\n').filter(Boolean)) {
      const { kind, what } = JSON.parse(line);
      (noted[kind as keyof Noted] as unknown[]).push(what);
    }
    return noted;
  }

  /**
   * Waits until the app has answered what the interface has asked for so far.
   * Requests are answered in turn, so the answer to a last one comes after
   * the answers to all others.
   */
  async settle(): Promise<void> {
    // a page asks for its data right after it has been drawn
    await this.page.evaluate(() => new Promise((go) => setTimeout(go, 50)));
    const nothing = { query: { id: 'nothing' } };
    await this.request('experiment:get:one', nothing);
    await this.page.evaluate(() => new Promise((go) => setTimeout(go, 50)));
  }

  /**
   * The errors so far that nothing caught, in the interface and in the main
   * process. Asking for them also forgets them: a test that expects one asks
   * before it ends, because no other test may have any.
   */
  async takeErrors(): Promise<string[]> {
    if (this.isRunning && !this.pageCrashed) await this.settle();
    const inMainProcess = this.noted().uncaught.slice(this.errorsTaken);
    this.errorsTaken += inMainProcess.length;
    return [...this.pageErrors.splice(0), ...inMainProcess];
  }

  /** From now on, each change of the database takes this much longer. */
  async slowDisk(ms: number): Promise<void> {
    await this.electron.evaluate((_electron, slowDiskMs) => {
      const state = (globalThis as unknown as WithState).__botticelliE2E;
      state.slowDiskMs = slowDiskMs;
    }, ms);
  }

  /**
   * Leaves the database no room to grow, as a full disk does, or as much as it
   * wants. What fits into the pages that it has can still be stored.
   */
  async fullDisk(isFull: boolean): Promise<void> {
    await this.electron.evaluate(
      (_electron, pages) => {
        const { database } = (globalThis as unknown as WithState)
          .__botticelliE2E;
        return new Promise<void>((resolve, reject) => {
          database.exec(`PRAGMA max_page_count = ${pages}`, (error) =>
            error ? reject(error) : resolve(),
          );
        });
      },
      // no database becomes smaller than it is
      isFull ? 1 : 1_000_000,
    );
  }

  /** The most rows that one query has returned since this was last asked. */
  async mostRows(): Promise<number> {
    return this.electron.evaluate(() => {
      const state = (globalThis as unknown as WithState).__botticelliE2E;
      const { mostRows } = state;
      state.mostRows = 0;
      return mostRows;
    });
  }

  /** Sets what the next recordings say, or why they cannot be understood. */
  transcripts(...next: (string | { error: string })[]): void {
    fs.writeFileSync(
      path.join(this.root, 'transcripts.json'),
      JSON.stringify(next),
    );
  }

  /** Turning recordings into text takes until the answer is called. */
  holdTranscripts(): () => void {
    const file = path.join(this.root, 'transcribing');
    fs.writeFileSync(file, '');
    return () => fs.rmSync(file);
  }

  /** How the programs for voice input were called, in turn. */
  get voiceCalls(): VoiceCall[] {
    const file = path.join(this.root, 'voice.jsonl');
    return fs.existsSync(file)
      ? fs
          .readFileSync(file, 'utf8')
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line))
      : [];
  }

  /** Chooses the file of the next save or open dialog. */
  async answerDialog(filePath: string): Promise<void> {
    await this.electron.evaluate((_electronModule, file) => {
      (globalThis as unknown as WithState).__botticelliE2E.dialogAnswers.push({
        canceled: false,
        filePath: file,
        filePaths: [file],
      });
    }, filePath);
  }

  /** Saves what ran in the interface; the main process saves its own. */
  private async savePageCoverage(): Promise<void> {
    // there is no page if the app has failed to start
    if (this.pageCrashed || (this.page?.isClosed() ?? true)) return;
    const session = await this.page.context().newCDPSession(this.page);
    const contexts: number[] = [];
    session.on('Runtime.executionContextCreated', ({ context }) =>
      contexts.push(context.id),
    );
    // announces the page's context and the preload script's isolated one
    await session.send('Runtime.enable');
    for (const contextId of contexts) {
      const { result } = await session.send('Runtime.evaluate', {
        contextId,
        returnByValue: true,
        expression: `JSON.stringify(Object.fromEntries(
          Object.entries(globalThis.__coverage__ ?? {})
            .map(([file, { s, f, b }]) => [file, { s, f, b }])))`,
      });
      if (result.value && result.value !== '{}') {
        fs.writeFileSync(
          path.join(COVERAGE, `interface-${randomUUID()}.json`),
          result.value,
        );
      }
    }
    await session.detach();
  }
}
