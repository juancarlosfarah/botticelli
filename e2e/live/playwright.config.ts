// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { defineConfig } from '@playwright/test';
import path from 'path';

import suite from '../playwright.config';

/** Only for `live.spec.ts`, which is not part of the suite. */
export default defineConfig({
  ...suite,
  testDir: __dirname,
  outputDir: path.join(__dirname, '..', '.results', 'live'),
  // every try costs money
  retries: 0,
  workers: 1,
  reporter: 'list',
});
