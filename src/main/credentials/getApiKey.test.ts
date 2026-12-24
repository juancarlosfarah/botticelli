// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProviderKind } from '../../shared/llm/providers';

const mocks = vi.hoisted(() => ({ folder: '/nowhere', isPackaged: true }));
vi.mock('electron', () => {
  const turn = (text: string): string => [...text].reverse().join('');
  return {
    app: {
      get isPackaged(): boolean {
        return mocks.isPackaged;
      },
      getPath: (name: string): string =>
        name === 'userData' ? mocks.folder : '/nowhere',
    },
    safeStorage: {
      isAsyncEncryptionAvailable: (): Promise<boolean> => Promise.resolve(true),
      encryptStringAsync: (text: string): Promise<Buffer> =>
        Promise.resolve(Buffer.from(turn(text))),
      decryptStringAsync: (
        bytes: Buffer,
      ): Promise<{ result: string; shouldReEncrypt: boolean }> =>
        Promise.resolve({
          result: turn(bytes.toString()),
          shouldReEncrypt: false,
        }),
    },
  };
});
vi.mock('electron-log/main', () => ({ default: { warn: vi.fn() } }));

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

describe('getApiKey', () => {
  beforeEach(() => {
    mocks.folder = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-'));
    mocks.isPackaged = true;
    for (const name of VARIABLES) vi.stubEnv(name, '');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(mocks.folder, { recursive: true, force: true });
  });

  it('finds a key in a file that shows none', async () => {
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

  it('takes one from the environment only for developers, and only if none is saved', async () => {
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
  ])('knows the variable of %s, %s', async (provider, variable) => {
    const { getApiKey } = await start();
    mocks.isPackaged = false;
    delete process.env[variable];
    expect(await getApiKey('a server', provider)).toBeNull();
    vi.stubEnv(variable, 'from the environment');
    expect(await getApiKey('a server', provider)).toBe('from the environment');
  });
});
