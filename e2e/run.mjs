// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { report } from './dashboard/report.mjs';

/**
 * Runs the whole suite and writes the dashboard:
 *
 *     yarn test:e2e
 *
 * `--parts` runs some of its parts (build, pack, unit, e2e, report), which is
 * how CI spreads them over several computers. The part `mutation` takes much
 * longer than the others, and runs only if it is named. Everything else goes
 * to Playwright, for example `-g "Brief"` for the tests with that name.
 *
 * The report is made of everything in `.results`, also of the results of
 * several computers, each in a folder of its own. `E2E_COMPUTERS` says how
 * many there should be.
 */
const PARTS = ['build', 'pack', 'unit', 'e2e', 'report'];
const ALL_PARTS = [...PARTS, 'mutation'];

const e2e = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(e2e);
const results = path.join(e2e, '.results');
const build = path.join(e2e, '.build');
const history = path.join(e2e, '.history');
// the measured files are named relative to the repository's root folder
process.chdir(root);

const chosen = process.argv.slice(2);
const option = chosen.findIndex((argument) => argument.startsWith('--parts='));
const parts =
  option < 0 ? PARTS : chosen.splice(option, 1)[0].slice(8).split(',');
const unknown = parts.filter((part) => !ALL_PARTS.includes(part));
if (unknown.length) {
  throw new Error(`there is no part "${unknown}"; choose from ${ALL_PARTS}`);
}

/** Runs one of the installed command-line tools; resolves to its exit code. */
function run(name, script, args, { env = {}, log } = {}) {
  const started = Date.now();
  const output = log ? fs.openSync(path.join(results, log), 'w') : 'inherit';
  return new Promise((resolve) => {
    spawn(
      process.execPath,
      [path.join(root, 'node_modules', script), ...args],
      {
        cwd: root,
        env: { ...process.env, ...env },
        stdio: ['ignore', output, output],
      },
    ).on('exit', (code) => {
      const seconds = Math.round((Date.now() - started) / 1000);
      console.log(`${name}: ${code ? 'failed' : 'done'} after ${seconds} s`);
      if (code && log) {
        console.log(
          fs.readFileSync(path.join(results, log), 'utf8').slice(-5000),
        );
      }
      resolve(code ?? 1);
    });
  });
}

/** Changes with the app's code, and with the other files that are named. */
function sourceHash(...others) {
  const hash = createHash('sha256');
  const files = ['src', 'examples']
    .flatMap((folder) =>
      fs.readdirSync(path.join(root, folder), {
        recursive: true,
        withFileTypes: true,
      }),
    )
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort();
  const settings = ['package.json', 'yarn.lock', 'electron.vite.config.ts'];
  for (const file of [...files, ...settings, ...others]) {
    hash.update(path.relative(root, path.resolve(file)));
    hash.update(fs.readFileSync(file));
  }
  return hash.digest('hex');
}

/** Makes something of the app, unless nothing has changed since last time. */
async function unlessDone(name, others, make) {
  const stamp = path.join(build, `${name}.hash`);
  const hash = sourceHash(...others);
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === hash) {
    console.log(`${name}: nothing has changed since the last one`);
    return 0;
  }
  fs.rmSync(stamp, { force: true });
  const code = await make();
  if (!code) fs.writeFileSync(stamp, hash);
  return code;
}

let builds = 0;
/**
 * Builds with electron-vite, half a second after the build before. It writes
 * the settings into a file that has the time in its name, and of two builds
 * that begin together, one can delete the file that the other is reading.
 */
const viteBuild = async (name, args, options) => {
  const before = builds;
  builds += 1;
  await wait(500 * before);
  return run(
    name,
    'electron-vite/bin/electron-vite.js',
    ['build', ...args],
    options,
  );
};

/** Builds the app with counters. */
const buildApp = () =>
  unlessDone(
    'build',
    ['e2e/coverage/instrument.mjs', 'e2e/coverage/electron.vite.config.ts'],
    async () => {
      const codes = await Promise.all(
        ['main', 'renderer'].map((part) =>
          viteBuild(
            `build (${part})`,
            [
              '--config',
              'e2e/coverage/electron.vite.config.ts',
              '--outDir',
              'e2e/.build/out',
            ],
            { env: { E2E_BUILD: part }, log: `build-${part}.log` },
          ),
        ),
      );
      return Math.max(...codes);
    },
  );

/**
 * Builds the app as for a release, into `out/`, and packs it. Needs no
 * certificate, and does not look for one.
 */
const packApp = () =>
  unlessDone(
    'pack',
    [
      'electron-builder.yml',
      'e2e/packed/electron-builder.cjs',
      'e2e/app/bootstrap.cjs',
    ],
    async () =>
      (await viteBuild('release build', [], {
        log: 'build-release.log',
      })) ||
      run(
        'pack',
        'electron-builder/cli.js',
        ['--dir', '--config', 'e2e/packed/electron-builder.cjs'],
        { env: { CSC_IDENTITY_AUTO_DISCOVERY: 'false' }, log: 'pack.log' },
      ),
  );

/** Mutation tests of the core logic. A later report shows them as well. */
async function putFaultsIn() {
  const code = await run(
    'mutation tests',
    '@stryker-mutator/core/bin/stryker.js',
    ['run', 'e2e/mutation/stryker.config.mjs'],
    { log: 'mutation.log' },
  );
  if (!code) {
    fs.mkdirSync(history, { recursive: true });
    fs.copyFileSync(
      path.join(results, 'mutation.json'),
      path.join(history, 'mutation.json'),
    );
  }
  return code;
}

const git = (...args) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

const about = {
  startedAt: new Date().toISOString(),
  commit: git('rev-parse', 'HEAD'),
  branch: process.env.GITHUB_HEAD_REF || git('branch', '--show-current'),
  changed: Boolean(git('status', '--porcelain', '--', 'src', 'e2e')),
  platform: process.platform,
  arch: process.arch,
  // tests chosen by name: the run says nothing about the others
  partial: chosen.some((argument) => !/^--(shard|project)=/.test(argument)),
  asleep: 0,
};
/** `run.json`: what this run is, for the dashboard. */
const writeAbout = () =>
  fs.writeFileSync(path.join(results, 'run.json'), JSON.stringify(about));

if (!parts.every((part) => part === 'report')) {
  fs.rmSync(results, { recursive: true, force: true });
  fs.mkdirSync(path.join(results, 'coverage'), { recursive: true });
  writeAbout();
  stayAwake();
}

/**
 * A laptop that goes to sleep stops the app in the middle of a test, which
 * then fails. This asks macOS to stay awake, and notes for how many seconds
 * the computer slept all the same, as when its lid was closed.
 */
function stayAwake() {
  if (process.platform === 'darwin') {
    spawn('caffeinate', ['-i', '-w', String(process.pid)], {
      stdio: 'ignore',
    }).unref();
  }
  let last = Date.now();
  setInterval(() => {
    const pause = (Date.now() - last) / 1000;
    last = Date.now();
    if (pause < 30) return;
    about.asleep += Math.round(pause);
    writeAbout();
  }, 1000).unref();
}

let failed = Math.max(
  ...(await Promise.all([
    parts.includes('build') ? buildApp() : 0,
    parts.includes('pack') ? packApp() : 0,
  ])),
);
if (failed) process.exit(failed);

// One after the other: how well a persona keeps to its rhythm depends on what
// else the computer has to do.
const codes = [
  parts.includes('unit') &&
    (await run(
      'unit tests',
      'vitest/vitest.mjs',
      [
        'run',
        '--config',
        'e2e/coverage/vitest.config.ts',
        '--reporter=default',
        '--reporter=json',
        '--outputFile.json=e2e/.results/unit.json',
      ],
      { log: 'unit.log' },
    )),
  parts.includes('e2e') &&
    (await run('end-to-end tests', '@playwright/test/cli.js', [
      'test',
      '--config',
      'e2e/playwright.config.ts',
      ...chosen,
    ])),
];
failed = Math.max(...codes.map(Number));
if (parts.includes('mutation')) failed ||= await putFaultsIn();
if (codes.some((code) => code !== false)) {
  about.seconds = Math.round((Date.now() - Date.parse(about.startedAt)) / 1000);
  writeAbout();
}

if (parts.includes('report')) {
  const { problems, dashboard } = report(
    results,
    Number(process.env.E2E_COMPUTERS ?? 1),
  );
  console.log(`\nDashboard: ${dashboard}`);
  for (const problem of problems) console.log(`- ${problem}`);
  failed ||= Number(problems.length > 0);
}
process.exit(failed);
