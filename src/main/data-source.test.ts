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
      // new versions bring their tables and columns up to date
      synchronize: true,
    });
  }
});
