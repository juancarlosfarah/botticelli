// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DeleteLlmCredentialChannel,
  GetLlmProvidersStatusChannel,
  SaveLlmCredentialChannel,
  TestLlmConnectionChannel,
} from './LlmChannels';

const mocks = vi.hoisted(() => ({
  store: {
    set: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
    list: vi.fn(),
  },
  getApiKey: vi.fn(),
  listModels: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), debug: vi.fn(), error: vi.fn() },
}));

vi.mock('electron-log/main', () => ({ default: mocks.log }));
vi.mock('../../credentials', () => ({
  credentialStore: (): typeof mocks.store => mocks.store,
  getApiKey: mocks.getApiKey,
  secureStorageAvailable: (): Promise<boolean> => Promise.resolve(true),
}));
vi.mock('../../llm/complete', () => ({ listModels: mocks.listModels }));

const SECRET = 'sk-test-0123456789abcdef';

const call = async (
  channel: { handle: (event: never, request: never) => Promise<void> },
  params?: unknown,
): Promise<unknown> => {
  const send = vi.fn();
  await channel.handle(
    { sender: { send } } as never,
    {
      responseChannel: 'reply',
      params,
    } as never,
  );
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0]).toBe('reply');
  return send.mock.calls[0][1];
};

const everythingLogged = (): string =>
  JSON.stringify(Object.values(mocks.log).map((fn) => fn.mock.calls));

describe('language model channels', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.store.list.mockResolvedValue([]);
  });

  it('saves a key without sending it back or logging it', async () => {
    const response = await call(new SaveLlmCredentialChannel(), {
      provider: 'anthropic',
      apiKey: SECRET,
    });
    expect(response).toEqual({ ok: true });
    expect(mocks.store.set).toHaveBeenCalledWith('anthropic', SECRET);
    expect(everythingLogged()).not.toContain(SECRET);
  });

  it('keys OpenAI-compatible servers by base URL', async () => {
    await call(new SaveLlmCredentialChannel(), {
      provider: 'openai-compatible',
      baseUrl: 'https://llm.example/v1/',
      apiKey: SECRET,
    });
    expect(mocks.store.set).toHaveBeenCalledWith(
      'openai-compatible:https://llm.example/v1',
      SECRET,
    );
    // without an address, it is a server on this computer
    for (const baseUrl of [undefined, ' ']) {
      await call(new SaveLlmCredentialChannel(), {
        provider: 'openai-compatible',
        baseUrl,
        apiKey: SECRET,
      });
      expect(mocks.store.set).toHaveBeenLastCalledWith(
        'openai-compatible:http://localhost:11434/v1',
        SECRET,
      );
    }
  });

  it('rejects unknown providers and empty keys', async () => {
    expect(
      await call(new SaveLlmCredentialChannel(), {
        provider: 'x',
        apiKey: SECRET,
      }),
    ).toEqual({ ok: false, error: 'Unknown language model provider.' });
    expect(
      await call(new SaveLlmCredentialChannel(), {
        provider: 'openai',
        apiKey: ' ',
      }),
    ).toEqual({ ok: false, error: 'Enter an API key.' });
    expect(await call(new SaveLlmCredentialChannel())).toMatchObject({
      ok: false,
    });
    expect(mocks.store.set).not.toHaveBeenCalled();
  });

  it('reports which providers have a key, never the keys', async () => {
    mocks.store.list.mockResolvedValue([
      { id: 'openai', updatedAt: '2026-12-01T00:00:00.000Z' },
      {
        id: 'openai-compatible:https://llm.example/v1',
        updatedAt: '2026-12-02T00:00:00.000Z',
      },
    ]);
    const response = (await call(new GetLlmProvidersStatusChannel())) as {
      providers: { credentialId: string; saved: boolean }[];
    };
    expect(
      response.providers.map(({ credentialId, saved }) => [
        credentialId,
        saved,
      ]),
    ).toEqual([
      ['openai', true],
      ['anthropic', false],
      ['google', false],
      ['openai-compatible:http://localhost:11434/v1', false],
      ['openai-compatible:https://llm.example/v1', true],
    ]);
    expect(mocks.store.get).not.toHaveBeenCalled();
  });

  it('tests a new key, or the saved one, and redacts errors', async () => {
    mocks.listModels.mockResolvedValueOnce(['gpt-4o']);
    expect(
      await call(new TestLlmConnectionChannel(), {
        provider: 'openai',
        apiKey: SECRET,
      }),
    ).toEqual({ ok: true, models: ['gpt-4o'] });
    expect(mocks.listModels).toHaveBeenCalledWith('openai', {
      baseUrl: undefined,
      apiKey: SECRET,
    });

    mocks.getApiKey.mockResolvedValueOnce('saved-key');
    mocks.listModels.mockRejectedValueOnce(
      new Error(`api.openai.com rejected the API key: ${SECRET}`),
    );
    const response = await call(new TestLlmConnectionChannel(), {
      provider: 'openai',
    });
    expect(mocks.listModels).toHaveBeenLastCalledWith('openai', {
      baseUrl: undefined,
      apiKey: 'saved-key',
    });
    expect(response).toEqual({
      ok: false,
      error: 'api.openai.com rejected the API key: [redacted]',
    });
    expect(everythingLogged()).not.toContain(SECRET);
  });

  it('removes a key', async () => {
    mocks.store.delete.mockResolvedValue(true);
    expect(
      await call(new DeleteLlmCredentialChannel(), { provider: 'google' }),
    ).toEqual({
      ok: true,
    });
    expect(mocks.store.delete).toHaveBeenCalledWith('google');
  });
});
