// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { ModelSettings, ProviderKind } from '../../../shared/llm/providers';
import type { ChatMessage } from '../../../shared/quiet/promptLayers';
import { ProviderError } from '../http';
import { RecordedRequest, fakeFetch } from '../testing';
import { ADAPTERS, AdapterResult } from './index';
import { toTurns } from './turns';

// what the prompt composer sends: the layers as system messages, then the
// conversation, which starts with the Interviewer's cue
const messages: ChatMessage[] = [
  { role: 'system', content: 'Interviewer prompt' },
  { role: 'system', content: 'Exchange prompt' },
  { role: 'assistant', content: 'How did you feel?' },
  { role: 'user', content: 'Strange.' },
  { role: 'user', content: 'Like someone was there.' },
];

const KEY = 'test-key-not-real';
const PARAMETERS = { temperature: 0.5, topP: 0.9, maxTokens: 100 };

// in full, because the model reads one and the export shows the other
const OPENING = '(The participant has joined the conversation.)';
const NOTE =
  'Added the user turn "(The participant has joined the conversation.)" before the first message, because this provider requires conversations to start with a user turn.';

/** What an adapter sends, and what it makes of this answer. */
async function complete(
  provider: ProviderKind,
  answer: unknown,
  {
    apiKey = KEY,
    messages: said = messages,
    ...settings
  }: Partial<ModelSettings> & {
    apiKey?: string | null;
    messages?: ChatMessage[];
  } = {},
): Promise<{ request: RecordedRequest; result: AdapterResult }> {
  const fetch = fakeFetch([{ body: answer }]);
  const result = await ADAPTERS[provider].complete(
    {
      settings: { provider, model: 'a-model', ...settings },
      apiKey,
      messages: said,
    },
    { fetch },
  );
  const [request] = fetch.requests;
  return { request, result };
}

/** What an adapter asks for to list the models, and what it finds. */
async function listModels(
  provider: ProviderKind,
  answer: unknown,
  connection: { apiKey: string | null; baseUrl?: string } = { apiKey: KEY },
): Promise<{ request: RecordedRequest; models: string[] }> {
  const fetch = fakeFetch([{ body: answer }]);
  const models = await ADAPTERS[provider].listModels(connection, { fetch });
  const [request] = fetch.requests;
  return { request, models };
}

describe('toTurns', () => {
  it('separates system texts, merges same-side messages and opens with the user', () => {
    expect(toTurns(messages)).toEqual({
      system: ['Interviewer prompt', 'Exchange prompt'],
      turns: [
        { role: 'user', texts: [OPENING] },
        { role: 'assistant', texts: ['How did you feel?'] },
        { role: 'user', texts: ['Strange.', 'Like someone was there.'] },
      ],
      notes: [NOTE],
    });
  });

  it('adds nothing when the conversation already starts with the user', () => {
    expect(toTurns([{ role: 'user', content: 'Hi' }]).notes).toEqual([]);
  });

  it('opens a conversation in which nobody has said anything', () => {
    expect(toTurns([])).toEqual({
      system: [],
      turns: [{ role: 'user', texts: [OPENING] }],
      notes: [NOTE],
    });
  });
});

describe('OpenAI', () => {
  it('sends the messages unchanged, with the parameters set', async () => {
    const { request, result } = await complete(
      ProviderKind.OpenAI,
      {
        model: 'a-model-of-may',
        choices: [{ message: { content: 'Tell me more.' } }],
      },
      // the address is another provider's
      { parameters: PARAMETERS, baseUrl: 'http://127.0.0.1:8080/v1' },
    );
    const parameters = {
      temperature: 0.5,
      top_p: 0.9,
      max_completion_tokens: 100,
    };
    expect(request).toStrictEqual({
      url: 'https://api.openai.com/v1/chat/completions',
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${KEY}`,
      },
      body: { model: 'a-model', messages, ...parameters },
    });
    expect(result).toStrictEqual({
      content: 'Tell me more.',
      responseModel: 'a-model-of-may',
      parameters,
      notes: [],
    });
  });

  it('reports refusals', async () => {
    await expect(
      complete(ProviderKind.OpenAI, {
        choices: [{ message: { content: null, refusal: 'No.' } }],
      }),
    ).rejects.toThrow(new ProviderError('The model declined to respond: No.'));
  });

  it('lists models to test a key', async () => {
    const { request, models } = await listModels(ProviderKind.OpenAI, {
      data: [{ id: 'b' }, {}, { id: 'a' }, { id: 7 }],
    });
    expect(request).toStrictEqual({
      url: 'https://api.openai.com/v1/models',
      method: 'GET',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${KEY}`,
      },
      body: undefined,
    });
    expect(models).toEqual(['a', 'b']);
  });
});

describe('OpenAI-compatible', () => {
  it('uses the configured base URL, max_tokens, and no key if none is set', async () => {
    const { request, result } = await complete(
      ProviderKind.OpenAICompatible,
      { model: 'a-model', choices: [{ message: { content: 'Ok' } }] },
      {
        baseUrl: 'http://127.0.0.1:8080/v1',
        parameters: PARAMETERS,
        apiKey: null,
      },
    );
    expect(request).toStrictEqual({
      url: 'http://127.0.0.1:8080/v1/chat/completions',
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: {
        model: 'a-model',
        messages,
        temperature: 0.5,
        top_p: 0.9,
        max_tokens: 100,
      },
    });
    expect(result.content).toBe('Ok');
  });

  it.each([
    ['http://127.0.0.1:8080/v1', 'http://127.0.0.1:8080/v1/models'],
    // Ollama
    [undefined, 'http://localhost:11434/v1/models'],
  ])('lists the models of the server at %s', async (baseUrl, url) => {
    const { request, models } = await listModels(
      ProviderKind.OpenAICompatible,
      { data: [{ id: 'llama3.1' }] },
      { apiKey: KEY, baseUrl },
    );
    expect(request).toMatchObject({
      url,
      headers: { authorization: `Bearer ${KEY}` },
    });
    expect(models).toEqual(['llama3.1']);
  });
});

describe('Anthropic', () => {
  it('sends the layers as system blocks and opens with a user turn', async () => {
    const { request, result } = await complete(
      ProviderKind.Anthropic,
      {
        model: 'a-model-of-may',
        stop_reason: 'end_turn',
        content: [
          { type: 'thinking', thinking: '…', text: 'Hm. ' },
          { type: 'text', text: 'Tell me ' },
          { type: 'text' },
          { type: 'text', text: 'more.' },
          { type: 'text', text: { not: 'a text' } },
        ],
      },
      { parameters: PARAMETERS },
    );
    const parameters = { max_tokens: 100, temperature: 0.5, top_p: 0.9 };
    expect(request).toStrictEqual({
      url: 'https://api.anthropic.com/v1/messages',
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01',
        'x-api-key': KEY,
      },
      body: {
        model: 'a-model',
        system: [
          { type: 'text', text: 'Interviewer prompt' },
          { type: 'text', text: 'Exchange prompt' },
        ],
        messages: [
          { role: 'user', content: [{ type: 'text', text: OPENING }] },
          {
            role: 'assistant',
            content: [{ type: 'text', text: 'How did you feel?' }],
          },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Strange.' },
              { type: 'text', text: 'Like someone was there.' },
            ],
          },
        ],
        ...parameters,
      },
    });
    expect(result).toStrictEqual({
      content: 'Tell me more.',
      responseModel: 'a-model-of-may',
      parameters,
      notes: [NOTE],
    });
  });

  it.each([
    [{ category: 'cyber' }, 'refusal: cyber'],
    [{ category: null }, 'refusal'],
    [undefined, 'refusal'],
  ])('reports refusals (%j)', async (stop_details, what) => {
    await expect(
      complete(ProviderKind.Anthropic, {
        stop_reason: 'refusal',
        stop_details,
        content: [],
      }),
    ).rejects.toThrow(
      new ProviderError(`The model declined to respond (${what}).`),
    );
  });

  it('lists models to test a key', async () => {
    const { request, models } = await listModels(ProviderKind.Anthropic, {
      data: [{ id: 'b' }, {}, { id: 'a' }, { id: 7 }],
    });
    expect(request).toStrictEqual({
      url: 'https://api.anthropic.com/v1/models?limit=1000',
      method: 'GET',
      headers: {
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01',
        'x-api-key': KEY,
      },
      body: undefined,
    });
    // in the provider's order: the newest is the first
    expect(models).toEqual(['b', 'a']);
  });
});

describe('Google Gemini', () => {
  it('maps roles and parameters, with the key in a header', async () => {
    const { request, result } = await complete(
      ProviderKind.Google,
      {
        modelVersion: 'a-model-001',
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                { text: 'hmm', thought: true },
                { text: 'Tell me ' },
                {},
                { text: 'more.' },
                { text: { not: 'a text' } },
              ],
            },
          },
        ],
      },
      { parameters: PARAMETERS },
    );
    const parameters = { temperature: 0.5, topP: 0.9, maxOutputTokens: 100 };
    expect(request).toStrictEqual({
      url: 'https://generativelanguage.googleapis.com/v1beta/models/a-model:generateContent',
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
      body: {
        systemInstruction: {
          parts: [{ text: 'Interviewer prompt' }, { text: 'Exchange prompt' }],
        },
        contents: [
          { role: 'user', parts: [{ text: OPENING }] },
          { role: 'model', parts: [{ text: 'How did you feel?' }] },
          {
            role: 'user',
            parts: [{ text: 'Strange.' }, { text: 'Like someone was there.' }],
          },
        ],
        generationConfig: parameters,
      },
    });
    expect(result).toStrictEqual({
      content: 'Tell me more.',
      responseModel: 'a-model-001',
      parameters,
      notes: [NOTE],
    });
  });

  it.each([
    ['models/a-model', 'models/a-model'],
    ['tuned/models/mine', 'models/tuned%2Fmodels%2Fmine'],
  ])('finds the model "%s"', async (model, path) => {
    const { request } = await complete(
      ProviderKind.Google,
      { candidates: [{}] },
      { model },
    );
    expect(request.url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/${path}:generateContent`,
    );
  });

  it('reports blocked prompts', async () => {
    await expect(
      complete(ProviderKind.Google, {
        promptFeedback: { blockReason: 'SAFETY' },
      }),
    ).rejects.toThrow(new ProviderError('The prompt was blocked (SAFETY).'));
  });

  it('lists only models that generate content', async () => {
    const supportedGenerationMethods = ['countTokens', 'generateContent'];
    const { request, models } = await listModels(ProviderKind.Google, {
      models: [
        { name: 'models/b', supportedGenerationMethods },
        { name: 'models/c', supportedGenerationMethods: ['embedContent'] },
        { name: 'models/d' },
        { supportedGenerationMethods },
        { name: 'tuned/models/a', supportedGenerationMethods },
      ],
    });
    expect(request).toStrictEqual({
      url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
      method: 'GET',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
      body: undefined,
    });
    expect(models).toEqual(['b', 'tuned/models/a']);
  });
});

/** An answer of OpenAI's API, which other servers copy. */
const choice = (content?: string, finish_reason = 'stop'): unknown => ({
  choices: [{ message: { content }, finish_reason }],
});

const OUT_OF_TOKENS =
  'The response reached the maximum number of tokens before any text; raise Max tokens.';

describe.each([
  {
    provider: ProviderKind.OpenAI,
    answer: choice,
    // an answer that has nothing where the text should be
    hollow: { choices: [{}] },
    limit: 'length',
    cutOff: OUT_OF_TOKENS,
    parameters: {},
  },
  {
    provider: ProviderKind.OpenAICompatible,
    answer: choice,
    hollow: { choices: [{}] },
    limit: 'length',
    cutOff: OUT_OF_TOKENS,
    parameters: {},
  },
  {
    provider: ProviderKind.Anthropic,
    answer: (text?: string, stop_reason = 'end_turn'): unknown => ({
      content: [{ type: 'text', text }],
      stop_reason,
    }),
    hollow: {},
    limit: 'max_tokens',
    cutOff: OUT_OF_TOKENS,
    // which this provider insists on
    parameters: { max_tokens: 16_000 },
  },
  {
    provider: ProviderKind.Google,
    answer: (text?: string, finishReason = 'STOP'): unknown => ({
      candidates: [{ content: { parts: [{ text }] }, finishReason }],
    }),
    hollow: { candidates: [{}] },
    limit: 'MAX_TOKENS',
    cutOff: 'The model returned no text (finish reason: MAX_TOKENS).',
    parameters: {},
  },
])(
  'any provider, here $provider',
  ({ provider, answer, hollow, limit, cutOff, parameters }) => {
    it('gets only the conversation if nothing else is set', async () => {
      const { request, result } = await complete(provider, answer('Hi.'), {
        messages: [{ role: 'user', content: 'Hello.' }],
      });
      expect(JSON.stringify(request.body)).toContain('Hello.');
      expect(JSON.stringify(request.body)).not.toMatch(
        /system|config|temperature|top_?p/i,
      );
      expect(result).toStrictEqual({
        content: 'Hi.',
        responseModel: undefined,
        parameters,
        notes: [],
      });
    });

    it('may run out of tokens in the middle of its text', async () => {
      const { result } = await complete(provider, answer('Tell me', limit));
      expect(result.content).toBe('Tell me');
    });

    it('may run out of tokens before any text', async () => {
      for (const text of ['', undefined]) {
        await expect(complete(provider, answer(text, limit))).rejects.toThrow(
          new ProviderError(cutOff),
        );
      }
    });

    it('may have nothing to say', async () => {
      for (const nothing of [answer(''), answer(), hollow]) {
        const { result } = await complete(provider, nothing);
        expect(result.content).toBe('');
      }
    });

    it('is not told about a key if there is none, and may list no models', async () => {
      const { request, models } = await listModels(
        provider,
        {},
        { apiKey: null },
      );
      expect(Object.keys(request.headers).join()).not.toMatch(
        /authorization|key/,
      );
      expect(models).toEqual([]);
    });
  },
);

it.each([
  [ProviderKind.OpenAI, {}],
  [ProviderKind.OpenAI, { choices: [] }],
  [ProviderKind.Google, {}],
  [ProviderKind.Google, { candidates: [] }],
])('%s: an answer with nothing in it is an error', async (provider, answer) => {
  await expect(complete(provider, answer)).rejects.toThrow(
    new ProviderError('The provider returned no answer.'),
  );
});
