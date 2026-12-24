// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProviderKind } from '../../shared/llm/providers';

const mocks = vi.hoisted(() => ({
  folder: '/nowhere',
  isPackaged: true,
  isEncryptionAvailable: true,
  backend: 'gnome_libsecret',
}));
vi.mock('electron', () => ({
  app: {
    get isPackaged(): boolean {
      return mocks.isPackaged;
    },
    getPath: (name: string): string =>
      name === 'userData' ? mocks.folder : '/nowhere',
  },
  safeStorage: {
    isEncryptionAvailable: (): boolean => mocks.isEncryptionAvailable,
    getSelectedStorageBackend: (): string => mocks.backend,
    encryptString: (text: string): Buffer =>
      Buffer.from([...text].reverse().join(''), 'utf8'),
    decryptString: (bytes: Buffer): string =>
      [...bytes.toString('utf8')].reverse().join(''),
  },
}));

// whoever runs the tests may have keys of their own in some of them
const VARIABLES = [
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'GEMINI_API_KEY',
  'GOOGLE_API_KEY',
  'OPENAI_COMPATIBLE_API_KEY',
];

const start = (): Promise<typeof import('./index')> => {
  vi.resetModules();
  return import('./index');
};

describe('saved keys', () => {
  const { platform } = process;
  const on = (value: NodeJS.Platform): void => {
    Object.defineProperty(process, 'platform', { value });
  };

  beforeEach(() => {
    mocks.folder = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-'));
    Object.assign(mocks, {
      isPackaged: true,
      isEncryptionAvailable: true,
      backend: 'gnome_libsecret',
    });
    for (const name of VARIABLES) vi.stubEnv(name, '');
  });
  afterEach(() => {
    on(platform);
    vi.unstubAllEnvs();
    fs.rmSync(mocks.folder, { recursive: true, force: true });
  });

  it('need a place that keeps them secret', async () => {
    const { secureStorageAvailable } = await start();
    const isAvailable = (
      system: NodeJS.Platform,
      backend = 'unknown',
    ): boolean => {
      on(system);
      mocks.backend = backend;
      return secureStorageAvailable();
    };
    expect(isAvailable('darwin')).toBe(true);
    expect(isAvailable('win32')).toBe(true);
    expect(isAvailable('linux', 'gnome_libsecret')).toBe(true);
    // encrypted with a key that everybody can read in Chromium's source
    expect(isAvailable('linux', 'basic_text')).toBe(false);
    // elsewhere, there is only one place
    expect(isAvailable('win32', 'basic_text')).toBe(true);
    mocks.isEncryptionAvailable = false;
    expect(isAvailable('darwin')).toBe(false);
  });

  it('are in a file that shows none of them', async () => {
    const { credentialStore, getApiKey } = await start();
    expect(credentialStore()).toBe(credentialStore());
    await credentialStore().set('openai', 'sk-test-0123456789abcdef');
    const file = path.join(mocks.folder, 'credentials.json');
    expect(fs.readFileSync(file, 'utf8')).not.toContain('sk-test');
    expect(await getApiKey('openai', ProviderKind.OpenAI)).toBe(
      'sk-test-0123456789abcdef',
    );
    expect(await getApiKey('google', ProviderKind.Google)).toBeNull();
  });

  it('come before those of the environment, which only developers use', async () => {
    const { credentialStore, getApiKey } = await start();
    const key = (): Promise<string | null> =>
      getApiKey('google', ProviderKind.Google);
    vi.stubEnv('GOOGLE_API_KEY', ' from the environment ');
    expect(await key()).toBeNull();
    mocks.isPackaged = false;
    expect(await key()).toBe('from the environment');
    vi.stubEnv('GEMINI_API_KEY', 'the first one');
    expect(await key()).toBe('the first one');
    await credentialStore().set('google', 'saved');
    expect(await key()).toBe('saved');
  });

  it.each([
    [ProviderKind.OpenAI, 'OPENAI_API_KEY'],
    [ProviderKind.Anthropic, 'ANTHROPIC_API_KEY'],
    [ProviderKind.OpenAICompatible, 'OPENAI_COMPATIBLE_API_KEY'],
  ])('of %s can come from %s', async (provider, variable) => {
    const { getApiKey } = await start();
    mocks.isPackaged = false;
    delete process.env[variable];
    expect(await getApiKey('a server', provider)).toBeNull();
    vi.stubEnv(variable, 'from the environment');
    expect(await getApiKey('a server', provider)).toBe('from the environment');
  });
});
