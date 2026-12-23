// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { type TestInfo, test as base, expect } from '@playwright/test';

import { App, type AppOptions } from './app';

type Fixtures = {
  /** How to start the app; change it with `test.use({ appOptions })`. */
  appOptions: AppOptions;
  /** The app, started on an empty folder of its own. */
  app: App;
};

/** Attaches what helps to understand a failure. */
async function explain(app: App, testInfo: TestInfo): Promise<void> {
  if (testInfo.status === testInfo.expectedStatus) return;
  await testInfo.attach('app log', {
    body: app.log,
    contentType: 'text/plain',
  });
  await testInfo.attach('model calls', {
    body: JSON.stringify(app.model.calls, null, 2),
    contentType: 'application/json',
  });
  if (app.isRunning) {
    await testInfo.attach('screenshot', {
      body: await app.page.screenshot(),
      contentType: 'image/png',
    });
  }
}

/**
 * The tests' `test`: gives each one an app, attaches what helps to understand
 * a failure, and checks that no test reached for the network.
 */
export const test = base.extend<Fixtures>({
  appOptions: [{}, { option: true }],
  app: [
    async ({ appOptions }, use, testInfo): Promise<void> => {
      const app = await App.start(appOptions);
      try {
        await use(app);
        await explain(app, testInfo);
        const { refused, uncaught } = app.noted();
        expect.soft(refused, 'addresses the app tried to reach').toEqual([]);
        expect.soft(uncaught, 'errors that nothing caught').toEqual([]);
      } finally {
        await app.dispose();
      }
    },
    // starting and stopping the app do not use up the test's own time
    { timeout: 120_000 },
  ],
});

export { expect };
