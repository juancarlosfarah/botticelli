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

const log = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock('electron-log/main', () => ({ default: log }));

// stands in for Electron's safeStorage: reversible, and never the plain text.
// `systemKey` stands for the operating system's key: what was encrypted with
// another one is still read, and the store is asked to encrypt it again.
const fakeCipher = (available = true, systemKey = 'enc'): Cipher => ({
  isAvailable: async () => available,
  encrypt: async (text) =>
    Buffer.from(`${systemKey}:${Buffer.from(text).toString('hex')}`),
  decrypt: async (data): ReturnType<Cipher['decrypt']> => {
    const [key, hex] = data.toString().split(':');
    return {
      result: Buffer.from(hex, 'hex').toString(),
      shouldReEncrypt: key !== systemKey,
    };
  },
});

const SECRET = 'sk-test-0123456789abcdef';

describe('CredentialStore', () => {
  let folder: string;
  let file: string;

  beforeEach(async () => {
    vi.clearAllMocks();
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

  it('encrypts a key again when the operating system asks', async () => {
    await new CredentialStore(file, fakeCipher()).set('openai', SECRET);
    const before = JSON.parse(await fs.readFile(file, 'utf8'));

    // the operating system's key has changed since the key was saved
    const store = new CredentialStore(file, fakeCipher(true, 'new'));
    expect(await store.get('openai')).toBe(SECRET);
    const after = JSON.parse(await fs.readFile(file, 'utf8'));
    expect(after.entries.openai.value).not.toBe(before.entries.openai.value);
    expect(after.entries.openai.updatedAt).toBe(
      before.entries.openai.updatedAt,
    );
    expect(JSON.stringify(after)).not.toContain(SECRET);

    // read again, it is left as it is
    const write = vi.spyOn(fs, 'writeFile');
    expect(await store.get('openai')).toBe(SECRET);
    expect(write).not.toHaveBeenCalled();
    write.mockRestore();
    expect(JSON.parse(await fs.readFile(file, 'utf8'))).toEqual(after);
    expect(log.warn).not.toHaveBeenCalled();
  });

  it('returns a key that it cannot encrypt again, and tries again later', async () => {
    await new CredentialStore(file, fakeCipher()).set('openai', SECRET);
    const before = await fs.readFile(file, 'utf8');

    const cipher = fakeCipher(true, 'new');
    vi.spyOn(cipher, 'encrypt').mockRejectedValueOnce(
      new Error(`cannot encrypt ${SECRET}`),
    );
    const store = new CredentialStore(file, cipher);
    expect(await store.get('openai')).toBe(SECRET);
    expect(await fs.readFile(file, 'utf8')).toBe(before);
    // the log says what went wrong, without the key
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.warn.mock.calls[0][0]).toContain('cannot encrypt [redacted]');
    expect(log.warn.mock.calls[0][0]).not.toContain(SECRET);

    expect(await store.get('openai')).toBe(SECRET);
    expect(await fs.readFile(file, 'utf8')).not.toBe(before);
    expect(log.warn).toHaveBeenCalledTimes(1);
  });

  it('returns a key that it cannot save again, and tries again later', async () => {
    await new CredentialStore(file, fakeCipher()).set('openai', SECRET);
    const before = await fs.readFile(file, 'utf8');

    // a folder where the store writes first makes writing fail on any system
    const inTheWay = `${file}.${process.pid}.tmp`;
    await fs.mkdir(inTheWay);
    const store = new CredentialStore(file, fakeCipher(true, 'new'));
    expect(await store.get('openai')).toBe(SECRET);
    expect(await fs.readFile(file, 'utf8')).toBe(before);
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.warn.mock.calls[0][0]).not.toContain(SECRET);

    await fs.rmdir(inTheWay);
    expect(await store.get('openai')).toBe(SECRET);
    expect(await fs.readFile(file, 'utf8')).not.toBe(before);
    expect(log.warn).toHaveBeenCalledTimes(1);
  });

  it('never encrypts a key again without secure storage', async () => {
    await new CredentialStore(file, fakeCipher()).set('openai', SECRET);
    const before = await fs.readFile(file, 'utf8');

    const store = new CredentialStore(file, fakeCipher(false, 'new'));
    expect(await store.get('openai')).toBe(SECRET);
    expect(await fs.readFile(file, 'utf8')).toBe(before);
  });

  it('says so when a key cannot be read without secure storage', async () => {
    await new CredentialStore(file, fakeCipher()).set('openai', SECRET);
    const unreadable = (available: boolean): CredentialStore =>
      new CredentialStore(file, {
        ...fakeCipher(available),
        decrypt: async (): ReturnType<Cipher['decrypt']> => {
          throw new Error('cannot decrypt');
        },
      });
    await expect(unreadable(false).get('openai')).rejects.toBeInstanceOf(
      SecureStorageUnavailableError,
    );
    await expect(unreadable(true).get('openai')).rejects.toThrow(
      'cannot decrypt',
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
