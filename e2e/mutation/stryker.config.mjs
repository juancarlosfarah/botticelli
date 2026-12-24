// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Puts one small fault after the other into the core of the app, such as `<`
 * instead of `<=`, and runs the unit tests against each. A fault that no test
 * notices shows code that runs in the tests, but whose outcome nobody checks.
 *
 * @type {import('@stryker-mutator/api/core').PartialStrykerOptions}
 */
export default {
  mutate: [
    // Triggers, prompts and the way through an interview
    'src/{main,shared}/quiet/**/*.ts',
    // what an interview leaves in the database
    'src/main/data-source.ts',
    'src/main/utils/**/*.ts',
    'src/main/channels/{audio,common,event,message,response}/*.ts',
    'src/main/channels/exchange/{Check,Complete,DeleteOneExchangeC,Dismiss,Start}*.ts',
    'src/main/channels/interaction/{SetCurrent,Start}*.ts',
    // Experiment files
    'src/{main,shared}/experimentFile/**/*.ts',
    // providers and their keys
    'src/{main,shared}/llm/**/*.ts',
    'src/main/credentials/**/*.ts',
    'src/shared/redact.ts',
    '!src/**/*.test.ts',
    // helps the tests, and is no part of the app
    '!src/main/llm/testing.ts',
  ],
  plugins: ['@stryker-mutator/vitest-runner', './e2e/mutation/ignoreLogs.mjs'],
  ignorers: ['log'],
  testRunner: 'vitest',
  vitest: { configFile: 'e2e/mutation/vitest.config.ts' },
  reporters: ['json', 'clear-text'],
  clearTextReporter: {
    logTests: false,
    reportTests: false,
    reportMutants: false,
  },
  jsonReporter: { fileName: 'e2e/.results/mutation.json' },
  tempDirName: 'e2e/.build/stryker',
  // for faults that make something wait for ever; other tests may take a while
  timeoutMS: 20_000,
  // the copies that the faults are put into need no more than this
  ignorePatterns: [
    '*',
    '!package.json',
    '!tsconfig*.json',
    '!vitest.config.ts',
    '!docs/**',
    '!examples/**',
    '!scripts/**',
    '!src/**',
    '!e2e/mutation/**',
  ],
  concurrency: Number(process.env.E2E_WORKERS ?? 4),
};
