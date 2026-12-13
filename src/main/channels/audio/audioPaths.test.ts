// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcMainEvent } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DeleteOneAudioChannel } from './DeleteOneAudioChannel';
import { GetManyAudioChannel } from './GetManyAudiosChannel';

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
  fs.mkdirSync(path.join(root, 'userData', 'saved_audios', 'message-1'), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(root, 'userData', 'saved_audios', 'message-1', 'a.webm'),
    'recording',
  );
  fs.writeFileSync(path.join(root, 'secret.webm'), 'not a recording');
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('the audio channels keep to the recordings folder', () => {
  it('reads the recordings of a message', async () => {
    const { event, sent } = reply();
    await new GetManyAudioChannel().handle(event, {
      responseChannel: 'r',
      params: { messageId: 'message-1' },
    });
    expect((sent() as unknown[]).length).toBe(1);
  });

  it('does not read a folder outside it', async () => {
    const { event, sent } = reply();
    await new GetManyAudioChannel().handle(event, {
      responseChannel: 'r',
      params: { messageId: '../..' },
    });
    expect(sent()).toEqual([]);
  });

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
