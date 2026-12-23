// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';

import { makeTestFolder } from './app';
import { type EarlierVersion, type Row, writeDatabase } from './database';
import type { test } from './test';

/** The database of an earlier version: its file, and the rows in it. */
export async function earlier(
  version: EarlierVersion,
): Promise<{ content: Buffer; rows: Record<string, Row[]> }> {
  const file = path.join(makeTestFolder(), 'database.sqlite');
  const database = await writeDatabase(file, version);
  return { content: fs.readFileSync(file), rows: await database.everything() };
}

/** For `test.use`: starts the app on the database of an earlier version. */
export const on = (
  version: EarlierVersion,
): Parameters<typeof test.use>[0] => ({
  // eslint-disable-next-line no-empty-pattern
  appOptions: async ({}, use): Promise<void> => {
    const { content } = await earlier(version);
    await use({ userData: { 'database.sqlite': content } });
  },
});

/** An id in these databases. */
export const idOf = (n: number): string =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
