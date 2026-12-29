// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import path from 'path';
import { expect, it, vi } from 'vitest';

const home = vi.hoisted(() => ({ isPackaged: true }));
vi.mock('electron', () => ({
  app: {
    get isPackaged(): boolean {
      return home.isPackaged;
    },
    getPath: (name: string): string => path.join('/home', name),
  },
}));
vi.mock('electron-log/main', () => ({ default: {} }));

it('the database is where the app keeps its data', async () => {
  for (const [isPackaged, database] of [
    [true, path.join('/home', 'userData', 'database.sqlite')],
    // a copy that runs from source has its own
    [false, path.resolve('database.sqlite')],
  ] as const) {
    home.isPackaged = isPackaged;
    vi.resetModules();
    const { AppDataSource } = await import('./data-source');
    expect(AppDataSource.options).toMatchObject({
      type: 'sqlite',
      database,
      // it would write what participants say into the log
      logging: false,
    });
  }
});

it('its tables change once SQLite overwrites what it deletes', async () => {
  const { AppDataSource, openDatabase } = await import('./data-source');
  const steps: string[] = [];
  vi.spyOn(AppDataSource, 'initialize').mockImplementation(async () => {
    steps.push('open');
    return AppDataSource;
  });
  vi.spyOn(AppDataSource, 'synchronize').mockImplementation(async () => {
    steps.push('synchronize');
  });
  vi.spyOn(AppDataSource, 'query').mockImplementation(async (query) => {
    steps.push(query);
    return [{ user_version: 1 }];
  });
  await openDatabase();
  expect(AppDataSource.options.synchronize).toBe(false);
  expect(steps).toEqual([
    'open',
    'PRAGMA secure_delete = ON',
    'synchronize',
    'PRAGMA user_version',
  ]);
});
