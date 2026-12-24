// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { swcPlugin } from 'electron-vite';
import { resolve } from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // same transform as the main-process build, so TypeORM entities get their decorator metadata
  plugins: [swcPlugin()],
  resolve: {
    alias: {
      '@main': resolve(__dirname, 'src/main'),
      '@shared': resolve(__dirname, 'src/shared'),
      '@renderer': resolve(__dirname, 'src/renderer/src'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    // no test takes this long, unless the computer has other things to do
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
