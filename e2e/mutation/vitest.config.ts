// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { defineConfig } from 'vitest/config';

import base from '../../vitest.config';

/**
 * The app's own unit tests, without those that read the source code: they
 * would notice any change of a line, whatever it does.
 */
export default defineConfig({
  ...base,
  test: {
    ...base.test,
    // with some faults, a test would wait for ever
    testTimeout: 5_000,
    exclude: [
      'node_modules',
      'src/{buildSecrets,copyrightNotices,logPrivacy}.test.ts',
      'src/**/*.smoke.test.ts',
    ],
  },
});
