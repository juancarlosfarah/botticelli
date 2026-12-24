// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';
import { expect, it, vi } from 'vitest';

import * as known from '../../shared/channels';
import type { IpcChannel } from '../interfaces/IpcChannel';

vi.mock('electron', () => ({
  app: { isPackaged: true, getPath: (): string => '/nowhere' },
}));
vi.mock('electron-log/main', () => ({ default: {} }));
vi.mock('../updates', () => ({}));

/** What the main process says without being asked. */
const NEWS: string[] = [
  known.LANGUAGE_CHANGED_CHANNEL,
  known.MESSAGES_CHANGED_CHANNEL,
  known.UPDATES_CHANGED_CHANNEL,
  known.VOICE_MODEL_PROGRESS_CHANNEL,
];

/** The files in a folder and in those inside of it, without tests. */
const filesIn = (folder: string): string[] =>
  fs
    .readdirSync(folder, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? filesIn(path.join(folder, entry.name))
        : path.join(folder, entry.name),
    )
    .filter((file) => !file.endsWith('.test.ts'));

it('there is one channel for each request, and it has its name', async () => {
  const names: string[] = [];
  for (const file of filesIn(__dirname)) {
    // what several channels have in common is none itself
    if (path.basename(path.dirname(file)) === 'common') continue;
    for (const part of Object.values(await import(file))) {
      const Channel = part as new () => IpcChannel;
      if (Channel.prototype?.handle) names.push(new Channel().getName());
    }
  }
  expect(names.sort()).toEqual(
    Object.values(known)
      .filter((name) => !NEWS.includes(name))
      .sort(),
  );
});
