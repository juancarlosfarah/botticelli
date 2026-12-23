// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { type UserConfig, defineConfig } from 'electron-vite';

import base from '../../electron.vite.config';
import { instrumentCoverage } from './instrument.mjs';

/** The app's own build, with counters added to every file of `src/`. */
const { main, preload, renderer } = base as UserConfig;

const processes: UserConfig = {
  main: { ...main, plugins: [instrumentCoverage(), ...(main?.plugins ?? [])] },
  preload: {
    ...preload,
    plugins: [instrumentCoverage(), ...(preload?.plugins ?? [])],
  },
};

const page: UserConfig = {
  renderer: {
    ...renderer,
    plugins: [instrumentCoverage(), ...(renderer?.plugins ?? [])],
    build: { ...renderer?.build, outDir: 'e2e/.build/out/renderer' },
  },
};

/** `run.mjs` builds the two halves at the same time. */
const halves: Record<string, UserConfig> = { main: processes, renderer: page };

export default defineConfig(
  halves[process.env.E2E_BUILD ?? ''] ?? { ...processes, ...page },
);
