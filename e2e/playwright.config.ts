// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { defineConfig } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';

/** Where every result of a run goes; `run.mjs` empties it first. */
const RESULTS = process.env.E2E_RESULTS ?? path.join(__dirname, '.results');

/**
 * The run's temporary folder, with one inside for each test. This file is read
 * again by every worker, which finds the folder in its environment.
 */
process.env.E2E_FOLDERS ??= fs.mkdtempSync(
  path.join(os.tmpdir(), 'botticelli-e2e-'),
);

export default defineConfig({
  globalTeardown: path.join(__dirname, 'app', 'cleanUp.ts'),
  testDir: path.join(__dirname, 'tests'),
  outputDir: path.join(RESULTS, 'attachments'),
  // each test has an app and a folder of its own, so all can run at once
  fullyParallel: true,
  // an app under test keeps about two cores busy
  workers:
    Number(process.env.E2E_WORKERS) ||
    Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2))),
  forbidOnly: Boolean(process.env.CI),
  // a second try tells a flaky test, which counts as a problem, from a failure
  retries: 1,
  // far more than most tests need, except on a computer that is very busy
  timeout: 120_000,
  expect: { timeout: 10_000 },
  // CI runs them on different computers: the interviews of the personas take
  // almost as long as everything else. Only the last tests need a packed app.
  projects: [
    { name: 'personas', testMatch: '**/personas.spec.ts' },
    { name: 'app', testIgnore: ['**/personas.spec.ts', '**/packed.spec.ts'] },
    { name: 'packed', testMatch: '**/packed.spec.ts' },
  ],
  reporter: [
    ['list'],
    ['json', { outputFile: path.join(RESULTS, 'tests.json') }],
  ],
});
