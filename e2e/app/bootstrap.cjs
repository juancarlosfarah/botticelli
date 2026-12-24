// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
'use strict';

/**
 * Runs before Botticelli's own code in every test. `app.ts` starts Electron
 * on a small app folder whose main script is a copy of this file; when
 * everything here is in place, it loads the app.
 *
 * 1. The guard. The computer may hold a real study's database, logs and keys
 *    in the app's usual folders. The app starts only if every folder it uses
 *    is inside the test's own temporary folder, and it is stopped as soon as
 *    it opens a database anywhere else.
 * 2. No network. Requests to a provider go to the simulated model server on
 *    this computer, and downloads to a server for files. Every other address
 *    is refused and noted. Only `live/live.spec.ts`, which the suite never
 *    runs, lets the app reach one provider.
 * 3. Answers to what would wait for a person: file dialogs, messages, the
 *    microphone permission, links that open in the browser.
 */

// Playwright finds Electron's module with this function, new in Node.js 22
process.getBuiltinModule ??= (id) => require(id);

const childProcess = require('child_process');
const electron = require('electron');
const fs = require('fs');
const inspector = require('inspector');
const { createRequire } = require('module');
const net = require('net');
const os = require('os');
const path = require('path');

const { app, dialog, net: web, safeStorage, shell } = electron;

/** The exit code that means "stopped by the guard". */
const GUARD_EXIT_CODE = 97;

const settings = JSON.parse(process.env.BOTTICELLI_E2E || '{}');

// ---------------------------------------------------------------- the guard

const stop = (reason) => {
  fs.writeSync(2, `E2E GUARD: ${reason}\n`);
  // Electron replaces `process.exit` by one that returns: the next line would
  // still run, and could be the one that opens the database
  process.reallyExit(GUARD_EXIT_CODE);
};

const root = settings.root ? fs.realpathSync(settings.root) : null;
// written by app.ts into the folder it creates, and nowhere else
if (!root || !fs.existsSync(path.join(root, 'botticelli-e2e.marker'))) {
  stop('this is not a test folder made by the end-to-end tests');
}

const isInside = (file) => {
  const relative = path.relative(root, path.resolve(String(file)));
  return !relative.startsWith('..') && !path.isAbsolute(relative);
};

const requireInside = (what, file) => {
  if (!isInside(file)) {
    stop(`${what} would be outside the test's folder: ${file}`);
  }
};

// a test of the guard itself leaves the app its usual folders
if (!settings.keepUsualFolders) {
  for (const [name, folder] of Object.entries({
    userData: 'user-data',
    logs: 'logs',
    crashDumps: 'crash-dumps',
    documents: 'documents',
    downloads: 'downloads',
  })) {
    const target = path.join(root, folder);
    fs.mkdirSync(target, { recursive: true });
    app.setPath(name, target);
  }
}

requireInside('the home folder', os.homedir());
requireInside('the working folder', process.cwd());
// where the app's log goes on Windows and on Linux
for (const name of ['APPDATA', 'XDG_CONFIG_HOME']) {
  if (process.env[name]) requireInside(`the ${name} folder`, process.env[name]);
}
for (const name of ['userData', 'sessionData', 'logs', 'documents']) {
  requireInside(`the ${name} folder`, app.getPath(name));
}

// the packages of the app under test, as the app itself finds them
const appRequire = createRequire(settings.main);

const sqlite3 = appRequire('sqlite3');
sqlite3.Database = new Proxy(sqlite3.Database, {
  construct(Database, args) {
    requireInside('the database', args[0]);
    return new Database(...args);
  },
});

// ------------------------------------------------------------- what happened

/**
 * Keeps in a file what `App.noted()` returns: addresses that the app tried to
 * reach, links it opened, dialogs it showed, and errors that nothing caught.
 * So all of it is still known when the app has ended.
 */
const note = (kind, what) =>
  fs.appendFileSync(
    path.join(root, 'noted.jsonl'),
    `${JSON.stringify({ kind, what })}\n`,
  );

/** What the tests read and set, through `app.evaluate`. */
const state = {
  /** The answers to the next dialogs. Without one, they are canceled. */
  dialogAnswers: [],
  electron,
  appRequire,
  /** How long each change of the database takes in addition. */
  slowDiskMs: settings.slowDiskMs ?? 0,
};
globalThis.__botticelliE2E = state;

// ------------------------------------------------------------- a slow disk

// Some things are stored only after they are on the screen. On a slow disk that
// takes long, and shows which tests, or parts of the app, do not wait for it.
const slowly = (change) => {
  if (state.slowDiskMs) setTimeout(change, state.slowDiskMs);
  else change();
};
const { prototype } = sqlite3.Database;
const { all, run } = prototype;
let inTransaction = false;
prototype.all = function (sql, ...rest) {
  const query = () => all.call(this, sql, ...rest);
  if (/^(COMMIT|ROLLBACK)$/.test(sql)) {
    slowly(() => {
      inTransaction = false;
      query();
    });
  } else {
    inTransaction ||= /^BEGIN/.test(sql);
    query();
  }
  return this;
};
prototype.run = function (sql, ...rest) {
  const change = () => run.call(this, sql, ...rest);
  if (inTransaction) change();
  else slowly(change);
  return this;
};

// ---------------------------------------------------------------- no network

const isLocal = (host) =>
  ['127.0.0.1', '::1', '[::1]', 'localhost'].includes(host);
/** For Node.js: the interface never asks a provider anything itself. */
const isAllowed = (host) => isLocal(host) || host === settings.live;

/** The hosts of the hosted providers, played by the simulated model server. */
const PROVIDER_HOSTS = [
  'api.openai.com',
  'api.anthropic.com',
  'generativelanguage.googleapis.com',
];
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const host = PROVIDER_HOSTS.find(
    (name) =>
      name !== settings.live && String(input).startsWith(`https://${name}/`),
  );
  return realFetch(
    host && settings.model
      ? String(input).replace('https:/', settings.model)
      : input,
    init,
  );
};

// the model for voice input
const DOWNLOADS = 'https://huggingface.co/';
const realWebFetch = web.fetch;
web.fetch = (input, init) =>
  realWebFetch(
    settings.files
      ? String(input).replace(DOWNLOADS, `${settings.files}/`)
      : input,
    init,
  );

// every connection of Node.js, whichever package opens it
const realConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function connect(...args) {
  const [first] = Array.isArray(args[0]) ? args[0] : args;
  const options =
    typeof first === 'object' ? first : { port: first, host: args[1] };
  const host = options.host || 'localhost';
  if (options.path || isAllowed(host)) {
    return realConnect.apply(this, args);
  }
  note('refused', host);
  return this.destroy(new Error(`E2E GUARD: no network in tests (${host})`));
};

// every connection of Chromium: the interface, updates and downloads
app.commandLine.appendSwitch(
  'host-resolver-rules',
  'MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
);
app.on('session-created', (created) => {
  created.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    ({ url }, callback) => {
      const { hostname } = new URL(url);
      if (!isLocal(hostname) && !settings.expectedHosts?.includes(hostname)) {
        note('refused', hostname);
      }
      callback({ cancel: !isLocal(hostname) });
    },
  );
});

// What takes the app long goes faster if a test asks for it: a provider has
// five minutes to answer, and updates are looked for ten seconds after the
// start.
const shorter = {
  300_000: settings.providerTimeoutMs,
  10_000: settings.updateCheckMs,
};
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = Object.assign(
  (callback, ms, ...args) =>
    realSetTimeout(callback, shorter[ms] ?? ms, ...args),
  realSetTimeout,
);

// ------------------------------------------------- what a person would answer

const answerDialog = (kind, canceled) => {
  return async (...args) => {
    note('dialogs', { kind, options: args[args.length - 1] });
    return state.dialogAnswers.shift() ?? canceled;
  };
};
dialog.showSaveDialog = answerDialog('save', { canceled: true });
dialog.showOpenDialog = answerDialog('open', { canceled: true, filePaths: [] });
dialog.showMessageBox = answerDialog('message', { response: 0 });
dialog.showErrorBox = (title, content) =>
  note('dialogs', { kind: 'error', options: { title, content } });

shell.openExternal = async (url) => {
  note('opened', url);
};

if (process.platform === 'darwin') {
  electron.systemPreferences.askForMediaAccess = async () =>
    settings.microphone !== false;
}

// ----------------------------------------------- what comes with an installer

// the test's own folder instead of Electron's: it says where updates are, and
// may hold the programs for voice input
if (!settings.packed) {
  Object.defineProperty(process, 'resourcesPath', {
    value: path.join(root, 'resources'),
  });
}

const realExecFile = childProcess.execFile;
childProcess.execFile = (file, args, options, callback) => {
  const program = path.basename(String(file)).replace(/\.exe$/, '');
  return ['ffmpeg', 'whisper-cli'].includes(program)
    ? realExecFile(
        process.execPath,
        [path.join(__dirname, 'voiceTools.cjs'), program, ...args],
        {
          ...options,
          env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        },
        callback,
      )
    : realExecFile(file, args, options, callback);
};

// Keys are encrypted by the system, with Chromium's mock keychain on macOS.
// Test computers with Linux have no keyring, and the app rightly refuses to
// save keys there: except in the tests of that refusal, say that there is one,
// and let Electron encrypt with a password that is built into it. Electron
// has two sets of functions for this, and the later versions of the app use
// the asynchronous ones.
app.commandLine.appendSwitch('use-mock-keychain');
if (settings.secureStorage === false) {
  safeStorage.isEncryptionAvailable = () => false;
  safeStorage.isAsyncEncryptionAvailable = async () => false;
} else if (process.platform === 'linux' && settings.secureStorage !== 'none') {
  safeStorage.setUsePlainTextEncryption(true);
  safeStorage.getSelectedStorageBackend = () => 'gnome_libsecret';
  const { encryptStringAsync, decryptStringAsync } = safeStorage;
  if (encryptStringAsync) {
    // the first letters say which key it was: v10 the built-in one, v11 that
    // of a keyring
    const marked = (encrypted, mark) =>
      Buffer.concat([Buffer.from(mark), encrypted.subarray(3)]);
    safeStorage.encryptStringAsync = async (text) =>
      marked(await encryptStringAsync.call(safeStorage, text), 'v11');
    safeStorage.decryptStringAsync = (encrypted) =>
      decryptStringAsync.call(safeStorage, marked(encrypted, 'v10'));
  }
}

// Windows stay out of the way of whoever uses the computer. The page is
// still drawn, so that screenshots work.
if (!settings.show) {
  app.dock?.hide();
  app.on('browser-window-created', (_event, window) => {
    window.setOpacity(0);
    // clicks go to what is under the window, not to what nobody sees; those
    // of the tests reach the page by another way
    window.setIgnoreMouseEvents(true);
    window.show = () => window.showInactive();
    window.focus = () => {};
    window.setAlwaysOnTop = () => {};
  });
}

// ------------------------------------------------------------------ coverage

/** Saves how often each statement, function and branch ran, by file. */
state.saveCoverage = () => {
  const { __coverage__: coverage } = globalThis;
  if (!settings.coverage || !coverage) return;
  fs.writeFileSync(
    path.join(settings.coverage, `main-${process.pid}-${Date.now()}.json`),
    JSON.stringify(
      Object.fromEntries(
        Object.entries(coverage).map(([file, { s, f, b }]) => [
          file,
          { s, f, b },
        ]),
      ),
    ),
  );
};
process.on('exit', () => state.saveCoverage());

// ------------------------------------------------------------------ quitting

// Playwright controls the app through Node's debugger, and would let go of it
// at the very moment at which the app shuts down. Electron 25 can then run in
// circles for ever, on Linux in about one of 70 cases. So the app asks
// Playwright to let go first, in the words that it listens for, and shuts down
// after that. An app that nobody controls just quits.
app.on('will-quit', (event) => {
  if (!inspector.url()) return;
  event.preventDefault();
  fs.writeSync(2, 'Waiting for the debugger to disconnect...\n');
  inspector.close();
  // in here, the app still counts as quitting and would not start again
  setImmediate(() => app.quit());
});

// ------------------------------------------------------------------- the app

// Electron would show an error dialog and wait for a click. An error in the
// answer to a request comes as a rejection: the request then has no reply.
for (const kind of ['uncaughtException', 'unhandledRejection']) {
  process.on(kind, (error) => {
    note('uncaught', String(error?.stack ?? error));
    fs.writeSync(2, `E2E uncaught error: ${error?.stack ?? error}\n`);
  });
}

require(settings.main);

// A package chooses where the log goes, from the folders checked above. The
// app has logged its start by now, so the file has to be in the test's folder.
const holdsLog = (folder) =>
  fs
    .readdirSync(folder, { withFileTypes: true })
    .some((entry) =>
      entry.isDirectory()
        ? holdsLog(path.join(folder, entry.name))
        : entry.name === 'main.log',
    );
if (!holdsLog(root)) {
  stop("the app's log is not in the test's folder");
}

if (process.env.QUIT_AFTER) {
  const after = Number(process.env.QUIT_AFTER);
  app.whenReady().then(() => {
    // loaded again and then quit, as by the persona that hung
    setTimeout(() => electron.BrowserWindow.getAllWindows()[0]?.webContents.reload(), after - 600);
    setTimeout(() => {
      fs.writeSync(1, 'E2E quits\\n');
      app.quit();
    }, after);
  });
}
