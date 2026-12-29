// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WHISPER_MODEL_SIZE } from './binaries';
import {
  currentVoiceTools,
  downloadWhisperModel,
  isDownloading,
} from './index';
import type { DownloadOptions } from './model';

const mocks = vi.hoisted(() => ({
  isPackaged: true,
  userData: '/data',
  fetch: vi.fn(),
  info: vi.fn(),
  downloadVerified: vi.fn(),
}));
vi.mock('electron', () => ({
  app: {
    get isPackaged(): boolean {
      return mocks.isPackaged;
    },
    getAppPath: (): string => '/repository',
    getPath: (): string => mocks.userData,
  },
  net: { fetch: mocks.fetch },
}));
vi.mock('electron-log/main', () => ({ default: { info: mocks.info } }));
vi.mock('./model', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  downloadVerified: mocks.downloadVerified,
}));

const { resourcesPath } = process;
beforeEach(() => {
  mocks.isPackaged = true;
  mocks.userData = '/data';
  // Electron sets it, and Node.js does not
  Object.assign(process, { resourcesPath: '/resources' });
  vi.clearAllMocks();
});
afterEach(() => {
  Object.assign(process, { resourcesPath });
});

describe('the programs for voice input', () => {
  it('come with an installed copy, or from a package of the repository', () => {
    const { paths, status } = currentVoiceTools();
    expect(path.dirname(paths.ffmpeg)).toBe(path.join('/resources', 'bin'));
    expect(paths.model).toBe(path.join('/data', 'models', 'ggml-base.bin'));
    expect(status).toMatchObject({ ffmpeg: false, available: false });

    mocks.isPackaged = false;
    expect(currentVoiceTools().paths.ffmpeg).toContain('ffmpeg-static');
  });
});

describe('the model for voice input', () => {
  /** What the download was asked for; `settle` ends it. */
  const begin = (): { options: () => DownloadOptions; settle: () => void } => {
    let settle = (): void => undefined;
    mocks.downloadVerified.mockImplementation(
      () => new Promise<void>((resolve) => (settle = resolve)),
    );
    return {
      options: () => mocks.downloadVerified.mock.calls[0][0],
      settle: () => settle(),
    };
  };

  it('is downloaded once, for everybody who asks', async () => {
    const { options, settle } = begin();
    const [first, second] = [vi.fn(), vi.fn()];
    const downloads = [
      downloadWhisperModel(first),
      downloadWhisperModel(second),
      downloadWhisperModel(),
    ];
    expect(mocks.downloadVerified).toHaveBeenCalledTimes(1);
    expect(isDownloading()).toBe(true);
    expect(options()).toMatchObject({
      url: expect.stringContaining('ggml-base.bin'),
      dest: path.join('/data', 'models', 'ggml-base.bin'),
    });
    options().onProgress?.({ received: 1, total: 2 });
    for (const listener of [first, second]) {
      expect(listener.mock.calls).toEqual([[{ received: 1, total: 2 }]]);
    }
    // through the proxy of the system, if there is one
    const signal = new AbortController().signal;
    await options().fetch('https://example.org/model', { signal });
    expect(mocks.fetch).toHaveBeenCalledWith('https://example.org/model', {
      signal,
    });

    settle();
    await Promise.all(downloads);
    expect(isDownloading()).toBe(false);
    expect(mocks.info).toHaveBeenLastCalledWith(
      '[voice] the Whisper model is ready',
    );
    // nobody waits any more
    options().onProgress?.({ received: 2, total: 2 });
    expect(first).toHaveBeenCalledTimes(1);
  });

  it('is not downloaded again if it is there', async () => {
    mocks.userData = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-data-'));
    const { model } = currentVoiceTools().paths;
    fs.mkdirSync(path.dirname(model));
    fs.writeFileSync(model, '');
    fs.truncateSync(model, WHISPER_MODEL_SIZE);
    await downloadWhisperModel();
    fs.rmSync(mocks.userData, { recursive: true, force: true });
    expect(mocks.downloadVerified).not.toHaveBeenCalled();
  });

  it('can be downloaded again after a failure', async () => {
    mocks.downloadVerified.mockRejectedValueOnce(new Error('no connection'));
    await expect(downloadWhisperModel()).rejects.toThrow('no connection');
    mocks.downloadVerified.mockResolvedValueOnce(undefined);
    await downloadWhisperModel();
    expect(mocks.downloadVerified).toHaveBeenCalledTimes(2);
  });
});
