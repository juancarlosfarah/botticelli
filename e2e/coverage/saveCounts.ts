// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';
import { afterAll } from 'vitest';

type Counts = { s: unknown; f: unknown; b: unknown };

/** After each file of unit tests: saves how often each part of `src/` ran. */
afterAll(() => {
  const { __coverage__: coverage = {} } = globalThis as unknown as {
    __coverage__?: Record<string, Counts>;
  };
  const folder = path.resolve('e2e', '.results', 'coverage');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(
    path.join(folder, `unit-${randomUUID()}.json`),
    JSON.stringify(
      Object.fromEntries(
        Object.entries(coverage).map(([file, { s, f, b }]) => [
          file,
          { s, f, b },
        ]),
      ),
    ),
  );
});
