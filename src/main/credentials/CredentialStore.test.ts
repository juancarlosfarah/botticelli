// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  Cipher,
  CredentialStore,
  SecureStorageUnavailableError,
} from './CredentialStore';

// stands in for Electron's safeStorage: reversible, and never the plain text
const fakeCipher = (available = true): Cipher => ({
  isAvailable: () => available,
  encrypt: (text) => Buffer.from(`enc:${Buffer.from(text).toString('hex')}`),
  decrypt: (data) =>
    Buffer.from(data.toString().replace(/^enc:/, ''), 'hex').toString(),
});

const SECRET = 'sk-test-0123456789abcdef';

describe('CredentialStore', () => {
  let folder: string;
  let file: string;

  beforeEach(async () => {
    folder = await fs.mkdtemp(
      path.join(os.tmpdir(), 'botticelli-credentials-'),
    );
    file = path.join(folder, 'nested', 'credentials.json');
  });

  afterEach(async () => {
    await fs.rm(folder, { recursive: true, force: true });
  });

  it('saves, reads, lists and removes keys', async () => {
    const store = new CredentialStore(file, fakeCipher());
    expect(await store.get('openai')).toBeNull();

    await store.set('openai', `  ${SECRET}\n`);
    expect(await store.get('openai')).toBe(SECRET);
    expect((await store.list()).map((entry) => entry.id)).toEqual(['openai']);

    expect(await store.delete('openai')).toBe(true);
    expect(await store.delete('openai')).toBe(false);
    expect(await store.get('openai')).toBeNull();
  });

  it('writes only encrypted keys, readable by the owner only', async () => {
    const store = new CredentialStore(file, fakeCipher());
    await store.set('anthropic', SECRET);
    const raw = await fs.readFile(file, 'utf8');
    expect(raw).not.toContain(SECRET);
    if (process.platform !== 'win32') {
      expect((await fs.stat(file)).mode & 0o777).toBe(0o600);
    }
    // not even for a moment
    const rename = vi.spyOn(fs, 'rename');
    let mode = 0;
    rename.mockImplementationOnce(async (from) => {
      mode = (await fs.stat(from)).mode & 0o777;
    });
    await store.set('google', SECRET);
    rename.mockRestore();
    if (process.platform !== 'win32') expect(mode).toBe(0o600);
    // another instance (e.g. after a restart) reads the same file
    expect(await new CredentialStore(file, fakeCipher()).get('anthropic')).toBe(
      SECRET,
    );
  });

  it('refuses to save keys without secure storage', async () => {
    const store = new CredentialStore(file, fakeCipher(false));
    await expect(store.set('openai', SECRET)).rejects.toMatchObject({
      name: 'SecureStorageUnavailableError',
      message:
        'Secure storage is not available on this system, so API keys cannot be saved. On Linux, install and unlock a keyring (e.g. GNOME Keyring or KWallet).',
    });
    await expect(fs.access(file)).rejects.toThrow();
  });

  it('does not read a saved key without secure storage', async () => {
    await new CredentialStore(file, fakeCipher()).set('openai', SECRET);
    const store = new CredentialStore(file, fakeCipher(false));
    await expect(store.get('openai')).rejects.toBeInstanceOf(
      SecureStorageUnavailableError,
    );
    // which ones there are is no secret
    expect(await store.list()).toHaveLength(1);
  });

  it('leaves a file alone that it cannot read', async () => {
    const store = new CredentialStore(file, fakeCipher());
    await fs.mkdir(path.dirname(file));
    for (const text of [
      '{"version":2,"entries":{}}',
      '{"version":1}',
      '3',
      'null',
    ]) {
      await fs.writeFile(file, text);
      for (const act of [
        store.set('openai', SECRET),
        store.get('openai'),
        store.delete('openai'),
        store.list(),
      ]) {
        await expect(act).rejects.toThrow(
          'The credential file has an unknown format.',
        );
      }
      expect(await fs.readFile(file, 'utf8')).toBe(text);
    }
    await fs.rm(file);
    // a folder instead of the file: something else than "there is none"
    await fs.mkdir(file);
    await expect(store.get('openai')).rejects.toThrow('EISDIR');
  });

  it('rejects empty keys', async () => {
    const store = new CredentialStore(file, fakeCipher());
    await expect(store.set('openai', '   ')).rejects.toThrow('empty');
  });

  it('keeps every key when several are saved at once', async () => {
    const store = new CredentialStore(file, fakeCipher());
    await Promise.all(
      ['openai', 'anthropic', 'google'].map((id) => store.set(id, `${id}-key`)),
    );
    expect((await store.list()).map((entry) => entry.id).sort()).toEqual([
      'anthropic',
      'google',
      'openai',
    ]);
  });
});
