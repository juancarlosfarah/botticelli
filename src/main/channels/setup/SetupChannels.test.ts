// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { IpcMainEvent } from 'electron';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VOICE_MODEL_PROGRESS_CHANNEL } from '../../../shared/channels';
import type { DownloadProgress } from '../../voice/model';
import { DownloadVoiceModelChannel } from './SetupChannels';

const mocks = vi.hoisted(() => ({
  downloadWhisperModel: vi.fn(),
  warn: vi.fn(),
}));
vi.mock('electron-log/main', () => ({ default: { warn: mocks.warn } }));
vi.mock('../../updates', () => ({}));
vi.mock('../../voice', () => ({
  downloadWhisperModel: mocks.downloadWhisperModel,
}));

describe('the download of the model for voice input', () => {
  let isDestroyed = false;
  const send = vi.fn();
  const event = { sender: { send, isDestroyed: (): boolean => isDestroyed } };
  const handle = (): Promise<void> =>
    new DownloadVoiceModelChannel().handle(event as unknown as IpcMainEvent, {
      responseChannel: 'reply',
    });

  beforeEach(() => {
    isDestroyed = false;
    vi.clearAllMocks();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('says how far it is, a few times each second, and that it is done', async () => {
    mocks.downloadWhisperModel.mockImplementation(
      async (tell: (progress: DownloadProgress) => void) => {
        for (const received of [1, 2, 3]) {
          tell({ received, total: 5 });
          vi.advanceTimersByTime(150);
        }
        // the end is always told
        tell({ received: 4, total: 5 });
        tell({ received: 5, total: 5 });
      },
    );
    await handle();
    expect(send.mock.calls).toEqual([
      ...[1, 3, 5].map((received) => [
        VOICE_MODEL_PROGRESS_CHANNEL,
        { received, total: 5 },
      ]),
      ['reply', { ok: true }],
    ]);
  });

  it('goes on if the window is closed', async () => {
    mocks.downloadWhisperModel.mockImplementation(
      async (tell: (progress: DownloadProgress) => void) => {
        isDestroyed = true;
        tell({ received: 1, total: 2 });
      },
    );
    await handle();
    expect(send.mock.calls).toEqual([['reply', { ok: true }]]);
  });

  it('says why it failed', async () => {
    mocks.downloadWhisperModel.mockRejectedValue(new Error('no connection'));
    await handle();
    expect(send.mock.calls).toEqual([
      ['reply', { ok: false, error: 'no connection' }],
    ]);
    expect(mocks.warn).toHaveBeenCalledWith(
      'voice:model:download failed: no connection',
    );
  });
});
