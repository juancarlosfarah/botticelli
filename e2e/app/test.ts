// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { type TestInfo, test as base, expect } from '@playwright/test';

import { App, type AppOptions } from './app';

type Fixtures = {
  /** How to start the app; change it with `test.use({ appOptions })`. */
  appOptions: AppOptions;
  /** The app, started on an empty folder of its own. */
  app: App;
  /**
   * An app that several tests use one after the other, for tests that only ask
   * the main process for something. Each has to make what it needs, and must
   * not expect the app to be empty.
   */
  sharedApp: App;
};
type WorkerFixtures = { workerApp: App };

/** Attaches what helps to understand a failure. */
async function explain(app: App, testInfo: TestInfo): Promise<void> {
  if (testInfo.status === testInfo.expectedStatus) return;
  const screenshot = app.isRunning
    ? await app.page.screenshot().catch(() => null)
    : null;
  // how it ended, in case nobody asked it to
  const { exitCode, signalCode } = app.process ?? {};
  await testInfo.attach('app log', {
    body: `${app.log}\nexit code: ${exitCode}, signal: ${signalCode}`,
    contentType: 'text/plain',
  });
  await testInfo.attach('model calls', {
    body: JSON.stringify(app.model.calls, null, 2),
    contentType: 'application/json',
  });
  if (screenshot) {
    await testInfo.attach('screenshot', {
      body: screenshot,
      contentType: 'image/png',
    });
  }
}

/** Whatever a test is about, these have to be empty at its end. */
async function expectNoTraces(app: App): Promise<void> {
  const errors = await app.takeErrors();
  const { refused } = app.noted();
  expect.soft(refused, 'addresses the app tried to reach').toEqual([]);
  expect.soft(errors, 'errors that nothing caught').toEqual([]);
}

// starting and stopping the app do not use up the test's own time
const timeout = 120_000;

/**
 * The tests' `test`: gives each one an app, attaches what helps to understand
 * a failure, and checks that no test reached for the network.
 */
export const test = base.extend<Fixtures, WorkerFixtures>({
  appOptions: [{}, { option: true }],
  app: [
    async ({ appOptions }, use, testInfo): Promise<void> => {
      const app = await App.start(appOptions);
      try {
        await use(app);
        await explain(app, testInfo);
        await expectNoTraces(app);
      } finally {
        await app.dispose();
      }
    },
    { timeout },
  ],
  workerApp: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use): Promise<void> => {
      const app = await App.start();
      try {
        await use(app);
      } finally {
        await app.dispose();
      }
    },
    { scope: 'worker', timeout },
  ],
  sharedApp: async ({ workerApp }, use, testInfo): Promise<void> => {
    await use(workerApp);
    await explain(workerApp, testInfo);
    await expectNoTraces(workerApp);
  },
});

export { expect };
