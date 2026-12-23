// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest';

import { ProviderKind } from '../../shared/llm/providers';
import { MissingApiKeyError, createComplete } from './complete';
import { fakeFetch } from './testing';

const messages = [
  { role: 'system' as const, content: 'Interviewer prompt' },
  { role: 'user' as const, content: 'Hello' },
];

const answer = (model: string): { body: unknown } => ({
  body: { model, choices: [{ message: { content: 'Hi!' } }] },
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

  it('records the base URL and the notes of an adapter', async () => {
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
    ).rejects.toBeInstanceOf(MissingApiKeyError);
    await expect(
      complete({ provider: 'google', model: 'gemini-2.5-flash' }, messages),
    ).rejects.toThrow(
      'No API key is saved for Google Gemini. Add one in Settings → Language model providers.',
    );
    expect(fetch.requests).toHaveLength(0);
  });
});
