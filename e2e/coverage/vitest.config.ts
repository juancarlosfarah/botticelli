// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { defineConfig } from 'vitest/config';

import base from '../../vitest.config';
import { instrumentCoverage } from './instrument.mjs';

/** The app's own unit tests, with counters added to every file of `src/`. */
export default defineConfig({
  ...base,
  plugins: [instrumentCoverage(), ...(base.plugins ?? [])],
  test: {
    ...base.test,
    setupFiles: ['e2e/coverage/saveCounts.ts'],
  },
});
