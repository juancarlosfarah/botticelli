// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { app, safeStorage } from 'electron';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { credentialStore, secureStorageAvailable } from './index';

// Electron says that it can encrypt as soon as the app is ready, even when the
// system gives it no key
vi.mock('electron', () => ({
  app: { getPath: vi.fn() },
  safeStorage: {
    isAsyncEncryptionAvailable: vi.fn(),
    encryptStringAsync: vi.fn(),
    decryptStringAsync: vi.fn(),
    getSelectedStorageBackend: (): string => 'gnome_libsecret',
  },
}));
vi.mock('electron-log/main', () => ({ default: { warn: vi.fn() } }));

const ownPlatform = process.platform;
const runOn = (platform: NodeJS.Platform): void => {
  Object.defineProperty(process, 'platform', { value: platform });
};

// what is encrypted starts with a mark for the key that was used
const encryptWith = (mark: string): void => {
  vi.mocked(safeStorage.encryptStringAsync).mockResolvedValue(
    Buffer.from(`${mark} and what is encrypted`),
  );
};

describe('secureStorageAvailable', () => {
  beforeEach(() => {
    vi.mocked(safeStorage.isAsyncEncryptionAvailable).mockResolvedValue(true);
  });

  afterEach(() => {
    runOn(ownPlatform);
  });

  it.each(['v11', 'v12'])(
    'accepts a Linux keyring, marked %s',
    async (mark) => {
      runOn('linux');
      encryptWith(mark);
      expect(await secureStorageAvailable()).toBe(true);
    },
  );

  it('refuses the key built into Chromium, for Linux without a keyring', async () => {
    runOn('linux');
    encryptWith('v10');
    expect(await secureStorageAvailable()).toBe(false);
  });

  it.each(['darwin', 'win32'] as const)(
    'accepts the key of %s, marked v10 as well',
    async (platform) => {
      runOn(platform);
      encryptWith('v10');
      expect(await secureStorageAvailable()).toBe(true);
    },
  );

  it('refuses when the system gives no key', async () => {
    runOn('darwin');
    vi.mocked(safeStorage.encryptStringAsync).mockRejectedValue(
      new Error('Error while encrypting the text'),
    );
    expect(await secureStorageAvailable()).toBe(false);
  });

  it('refuses before the app is ready', async () => {
    encryptWith('v11');
    vi.mocked(safeStorage.isAsyncEncryptionAvailable).mockResolvedValue(false);
    expect(await secureStorageAvailable()).toBe(false);
  });
});

describe('credentialStore', () => {
  let folder: string;

  beforeEach(async () => {
    folder = await fs.mkdtemp(
      path.join(os.tmpdir(), 'botticelli-credentials-'),
    );
    vi.mocked(app.getPath).mockReturnValue(folder);
    vi.mocked(safeStorage.isAsyncEncryptionAvailable).mockResolvedValue(true);
  });

  afterEach(async () => {
    await fs.rm(folder, { recursive: true, force: true });
  });

  it('reads a saved key even when the system no longer encrypts', async () => {
    encryptWith('v11');
    await credentialStore().set('openai', 'the key');

    vi.mocked(safeStorage.encryptStringAsync).mockRejectedValue(
      new Error('Error while encrypting the text'),
    );
    vi.mocked(safeStorage.decryptStringAsync).mockResolvedValue({
      result: 'the key',
      shouldReEncrypt: true,
    });
    expect(await credentialStore().get('openai')).toBe('the key');
  });
});
