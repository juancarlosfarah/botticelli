// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  Cipher,
  CredentialStore,
  SecureStorageUnavailableError,
} from './CredentialStore';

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
    expect(await store.get('openai')).toBe(SECRET);
    expect(JSON.parse(await fs.readFile(file, 'utf8'))).toEqual(after);
  });

  it('refuses to save keys without secure storage', async () => {
    const store = new CredentialStore(file, fakeCipher(false));
    await expect(store.set('openai', SECRET)).rejects.toBeInstanceOf(
      SecureStorageUnavailableError,
    );
    await expect(fs.access(file)).rejects.toThrow();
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
