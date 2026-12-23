// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcMainEvent } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DeleteOneAudioChannel } from './DeleteOneAudioChannel';

// recordings live in <tmp>/userData/saved_audios; other files sit beside it
let root = '';
vi.mock('@main/utils/path', async (importOriginal) => {
  const original = await importOriginal<typeof import('@main/utils/path')>();
  return {
    ...original,
    getUserAudioPath: (subpath = ''): string =>
      path.join(root, 'userData', 'saved_audios', subpath),
  };
});
vi.mock('electron', () => ({ app: {} }));
vi.mock('electron-log/main', () => ({
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('../../data-source', () => ({ AppDataSource: {} }));

const reply = (): {
  event: IpcMainEvent;
  sent: () => unknown;
} => {
  const send = vi.fn();
  return {
    event: { sender: { send } } as unknown as IpcMainEvent,
    sent: () => send.mock.calls[0]?.[1],
  };
};

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-audio-'));
  fs.mkdirSync(path.join(root, 'userData', 'saved_audios'), {
    recursive: true,
  });
  fs.writeFileSync(path.join(root, 'secret.webm'), 'not a recording');
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('the audio channels keep to the recordings folder', () => {
  it('does not delete a file outside it', async () => {
    const { event, sent } = reply();
    await new DeleteOneAudioChannel().handle(event, {
      responseChannel: 'r',
      params: { audioId: '../../secret' },
    });
    expect(fs.existsSync(path.join(root, 'secret.webm'))).toBe(true);
    expect(sent()).toMatchObject({ error: 'Invalid recording id.' });
  });
});
