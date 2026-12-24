// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ProviderKind } from '../../shared/llm/providers';
import {
  MissingApiKeyError,
  complete,
  createComplete,
  listModels,
} from './complete';
import { fakeFetch } from './testing';

vi.mock('../credentials', () => ({
  getApiKey: async (id: string): Promise<string> => `the key saved for ${id}`,
}));

const messages = [
  { role: 'system' as const, content: 'Interviewer prompt' },
  { role: 'user' as const, content: 'Hello' },
];

const answer = (model: string): { body: unknown } => ({
  body: { model, choices: [{ message: { content: 'Hi!' } }] },
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('createComplete', () => {
  it('uses OpenAI and its saved key for agents without a provider', async () => {
    const fetch = fakeFetch([answer('gpt-4o-2024-11-20')]);
    const getApiKey = vi.fn(async () => 'test-key');
    const complete = createComplete({ getApiKey, fetch });

    const outcome = await complete({ id: 'a1' }, messages);

    expect(getApiKey).toHaveBeenCalledWith('openai', ProviderKind.OpenAI);
    expect(outcome).toEqual({
      content: 'Hi!',
      provider: 'openai',
      model: 'gpt-4o-2024-11-20',
      parameters: {},
    });
  });

  it('records the model the provider reports when it differs', async () => {
    const fetch = fakeFetch([answer('gpt-4o-2024-08-06')]);
    const complete = createComplete({ getApiKey: async () => 'k', fetch });
    const outcome = await complete(
      { provider: 'openai', model: 'gpt-4o', parameters: { temperature: 0.2 } },
      messages,
    );
    expect(outcome).toMatchObject({
      model: 'gpt-4o',
      responseModel: 'gpt-4o-2024-08-06',
      parameters: { temperature: 0.2 },
    });
  });

  it('records what an adapter changed', async () => {
    const outcome = await createComplete({
      getApiKey: async () => 'k',
      fetch: fakeFetch([
        { body: { content: [{ type: 'text', text: 'Hi!' }] } },
      ]),
    })({ provider: 'anthropic', model: 'm' }, [
      { role: 'assistant', content: 'How are you?' },
    ]);
    expect(outcome).toEqual({
      content: 'Hi!',
      provider: 'anthropic',
      model: 'm',
      parameters: { max_tokens: 16_000 },
      notes: [expect.stringMatching(/^Added the user turn /)],
    });
  });

  it('records the base URL', async () => {
    const fetch = fakeFetch([answer('llama3.1')]);
    const getApiKey = vi.fn(async () => null);
    const complete = createComplete({ getApiKey, fetch });
    const outcome = await complete(
      {
        provider: 'openai-compatible',
        model: 'llama3.1',
        baseUrl: 'http://localhost:11434/v1/',
      },
      messages,
    );
    expect(getApiKey).toHaveBeenCalledWith(
      'openai-compatible:http://localhost:11434/v1',
      ProviderKind.OpenAICompatible,
    );
    expect(outcome.baseUrl).toBe('http://localhost:11434/v1');
    expect(outcome.responseModel).toBeUndefined();
  });

  it('takes an answer without text for an error', async () => {
    const complete = createComplete({
      getApiKey: async () => 'k',
      fetch: fakeFetch(
        ['', ' \n', null].map((content) => ({
          body: { choices: [{ message: { content } }] },
        })),
      ),
    });
    for (let nth = 1; nth <= 3; nth += 1) {
      await expect(complete({ id: 'a1' }, messages)).rejects.toThrow(
        'The model returned no text.',
      );
    }
  });

  it('asks for a key before calling a hosted provider without one', async () => {
    const fetch = fakeFetch([]);
    const complete = createComplete({ getApiKey: async () => null, fetch });
    await expect(
      complete({ provider: 'anthropic', model: 'claude-opus-5-5' }, messages),
    ).rejects.toMatchObject({ name: 'MissingApiKeyError' });
    await expect(
      complete({ provider: 'google', model: 'gemini-2.5-flash' }, messages),
    ).rejects.toThrow(
      'No API key is saved for Google Gemini. Add one in Settings → Language model providers.',
    );
    expect(fetch.requests).toHaveLength(0);
  });
});

describe('complete', () => {
  it('asks with the key that is saved for the provider', async () => {
    const fetch = fakeFetch([answer('m'), answer('m')]);
    vi.stubGlobal('fetch', fetch);
    for (const agent of [
      { provider: 'openai', model: 'm' },
      {
        provider: 'openai-compatible',
        model: 'm',
        baseUrl: 'http://127.0.0.1:8080/v1',
      },
    ]) {
      expect((await complete(agent, messages)).content).toBe('Hi!');
    }
    expect(fetch.requests.map(({ headers }) => headers.authorization)).toEqual([
      'Bearer the key saved for openai',
      'Bearer the key saved for openai-compatible:http://127.0.0.1:8080/v1',
    ]);
  });
});

describe('listModels', () => {
  it('needs a key, except on a server of one’s own', async () => {
    const list = { body: { data: [{ id: 'm' }] } };
    const fetch = fakeFetch([list, list]);
    vi.stubGlobal('fetch', fetch);
    await expect(
      listModels(ProviderKind.OpenAI, { apiKey: null }),
    ).rejects.toBeInstanceOf(MissingApiKeyError);
    expect(fetch.requests).toHaveLength(0);

    for (const [provider, apiKey] of [
      [ProviderKind.OpenAI, 'k'],
      [ProviderKind.OpenAICompatible, null],
    ] as const) {
      expect(await listModels(provider, { apiKey })).toEqual(['m']);
    }
  });

  it('asks once, and waits half a minute', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(() => new Promise<never>(() => undefined));
    const failed = expect(
      listModels(ProviderKind.OpenAI, { apiKey: 'k' }, fetch),
    ).rejects.toThrow('The request to api.openai.com timed out after 30 s.');
    await vi.advanceTimersByTimeAsync(30_000);
    await failed;
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
