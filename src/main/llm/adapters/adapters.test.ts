// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { ProviderKind } from '../../../shared/llm/providers';
import type { ChatMessage } from '../../../shared/quiet/promptLayers';
import { fakeFetch, noSleep } from '../testing';
import { anthropicAdapter } from './anthropic';
import { googleAdapter } from './google';
import { openAiAdapter, openAiCompatibleAdapter } from './openai';
import { OPENING_USER_TURN, OPENING_USER_TURN_NOTE, toTurns } from './turns';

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

describe('toTurns', () => {
  it('separates system texts, merges same-side messages and opens with the user', () => {
    expect(toTurns(messages)).toEqual({
      system: ['Interviewer prompt', 'Exchange prompt'],
      turns: [
        { role: 'user', texts: [OPENING_USER_TURN] },
        { role: 'assistant', texts: ['How did you feel?'] },
        { role: 'user', texts: ['Strange.', 'Like someone was there.'] },
      ],
      notes: [OPENING_USER_TURN_NOTE],
    });
  });

  it('adds nothing when the conversation already starts with the user', () => {
    expect(toTurns([{ role: 'user', content: 'Hi' }]).notes).toEqual([]);
  });
});

describe('OpenAI', () => {
  it('sends the messages unchanged, with the parameters set', async () => {
    const fetch = fakeFetch([
      {
        body: {
          model: 'gpt-4o-2024-05-13',
          choices: [{ message: { content: 'Tell me more.' } }],
        },
      },
    ]);
    const result = await openAiAdapter.complete(
      {
        settings: {
          provider: ProviderKind.OpenAI,
          model: 'gpt-4o-2024-05-13',
          parameters: { temperature: 1, maxTokens: 300 },
        },
        apiKey: KEY,
        messages,
      },
      { fetch, sleep: noSleep },
    );
    const [request] = fetch.requests;
    expect(request.url).toBe('https://api.openai.com/v1/chat/completions');
    expect(request.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(request.body).toEqual({
      model: 'gpt-4o-2024-05-13',
      messages,
      temperature: 1,
      max_completion_tokens: 300,
    });
    expect(result).toEqual({
      content: 'Tell me more.',
      responseModel: 'gpt-4o-2024-05-13',
      parameters: { temperature: 1, max_completion_tokens: 300 },
      notes: [],
    });
  });

  it('reports refusals', async () => {
    const fetch = fakeFetch([
      { body: { choices: [{ message: { content: null, refusal: 'No.' } }] } },
    ]);
    await expect(
      openAiAdapter.complete(
        {
          settings: { provider: ProviderKind.OpenAI, model: 'm' },
          apiKey: KEY,
          messages,
        },
        { fetch },
      ),
    ).rejects.toThrow('The model declined to respond: No.');
  });

  it('says so if the tokens run out before any text', async () => {
    const fetch = fakeFetch([
      {
        body: {
          choices: [{ message: { content: '' }, finish_reason: 'length' }],
        },
      },
    ]);
    await expect(
      openAiAdapter.complete(
        {
          settings: { provider: ProviderKind.OpenAI, model: 'm' },
          apiKey: KEY,
          messages,
        },
        { fetch },
      ),
    ).rejects.toThrow('raise Max tokens');
  });

  it('lists models to test a key', async () => {
    const fetch = fakeFetch([{ body: { data: [{ id: 'b' }, { id: 'a' }] } }]);
    await expect(
      openAiAdapter.listModels({ apiKey: KEY }, { fetch }),
    ).resolves.toEqual(['a', 'b']);
    expect(fetch.requests[0].url).toBe('https://api.openai.com/v1/models');
  });
});

describe('OpenAI-compatible', () => {
  it('uses the configured base URL, max_tokens, and no key if none is set', async () => {
    const fetch = fakeFetch([
      {
        body: { model: 'llama3.1', choices: [{ message: { content: 'Ok' } }] },
      },
    ]);
    const result = await openAiCompatibleAdapter.complete(
      {
        settings: {
          provider: ProviderKind.OpenAICompatible,
          model: 'llama3.1',
          baseUrl: 'http://127.0.0.1:8080/v1',
          parameters: { maxTokens: 50 },
        },
        apiKey: null,
        messages,
      },
      { fetch },
    );
    const [request] = fetch.requests;
    expect(request.url).toBe('http://127.0.0.1:8080/v1/chat/completions');
    expect(request.headers.authorization).toBeUndefined();
    expect(request.body).toMatchObject({ max_tokens: 50 });
    expect(result.content).toBe('Ok');
  });
});

describe('Anthropic', () => {
  it('sends the layers as system blocks and opens with a user turn', async () => {
    const fetch = fakeFetch([
      {
        body: {
          model: 'claude-opus-5-5',
          stop_reason: 'end_turn',
          content: [
            { type: 'thinking', thinking: '…' },
            { type: 'text', text: 'Tell me ' },
            { type: 'text', text: 'more.' },
          ],
        },
      },
    ]);
    const result = await anthropicAdapter.complete(
      {
        settings: {
          provider: ProviderKind.Anthropic,
          model: 'claude-opus-5-5',
        },
        apiKey: KEY,
        messages,
      },
      { fetch },
    );
    const [request] = fetch.requests;
    expect(request.url).toBe('https://api.anthropic.com/v1/messages');
    expect(request.headers['x-api-key']).toBe(KEY);
    expect(request.headers['anthropic-version']).toBe('2023-06-01');
    expect(request.body).toEqual({
      model: 'claude-opus-5-5',
      system: [
        { type: 'text', text: 'Interviewer prompt' },
        { type: 'text', text: 'Exchange prompt' },
      ],
      messages: [
        { role: 'user', content: [{ type: 'text', text: OPENING_USER_TURN }] },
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
      // required by the API; no sampling parameters unless set
      max_tokens: 16000,
    });
    expect(result).toEqual({
      content: 'Tell me more.',
      responseModel: 'claude-opus-5-5',
      parameters: { max_tokens: 16000 },
      notes: [OPENING_USER_TURN_NOTE],
    });
  });

  it('reports refusals', async () => {
    const fetch = fakeFetch([
      {
        body: {
          stop_reason: 'refusal',
          stop_details: { category: 'cyber' },
          content: [],
        },
      },
    ]);
    await expect(
      anthropicAdapter.complete(
        {
          settings: { provider: ProviderKind.Anthropic, model: 'm' },
          apiKey: KEY,
          messages,
        },
        { fetch },
      ),
    ).rejects.toThrow('The model declined to respond (refusal: cyber).');
  });
});

describe('Google Gemini', () => {
  it('maps roles and parameters, with the key in a header', async () => {
    const fetch = fakeFetch([
      {
        body: {
          modelVersion: 'gemini-2.5-flash-001',
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  { text: 'hmm', thought: true },
                  { text: 'Tell me more.' },
                ],
              },
            },
          ],
        },
      },
    ]);
    const result = await googleAdapter.complete(
      {
        settings: {
          provider: ProviderKind.Google,
          model: 'gemini-2.5-flash',
          parameters: { temperature: 0.5, topP: 0.9, maxTokens: 100 },
        },
        apiKey: KEY,
        messages,
      },
      { fetch },
    );
    const [request] = fetch.requests;
    expect(request.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    );
    expect(request.url).not.toContain(KEY);
    expect(request.headers['x-goog-api-key']).toBe(KEY);
    expect(request.body).toEqual({
      systemInstruction: {
        parts: [{ text: 'Interviewer prompt' }, { text: 'Exchange prompt' }],
      },
      contents: [
        { role: 'user', parts: [{ text: OPENING_USER_TURN }] },
        { role: 'model', parts: [{ text: 'How did you feel?' }] },
        {
          role: 'user',
          parts: [{ text: 'Strange.' }, { text: 'Like someone was there.' }],
        },
      ],
      generationConfig: { temperature: 0.5, topP: 0.9, maxOutputTokens: 100 },
    });
    expect(result.content).toBe('Tell me more.');
    expect(result.responseModel).toBe('gemini-2.5-flash-001');
  });

  it('reports blocked prompts', async () => {
    const fetch = fakeFetch([
      { body: { promptFeedback: { blockReason: 'SAFETY' } } },
    ]);
    await expect(
      googleAdapter.complete(
        {
          settings: { provider: ProviderKind.Google, model: 'm' },
          apiKey: KEY,
          messages,
        },
        { fetch },
      ),
    ).rejects.toThrow('The prompt was blocked (SAFETY).');
  });

  it('lists only models that generate content', async () => {
    const fetch = fakeFetch([
      {
        body: {
          models: [
            {
              name: 'models/gemini-2.5-flash',
              supportedGenerationMethods: ['generateContent'],
            },
            {
              name: 'models/embedding-001',
              supportedGenerationMethods: ['embedContent'],
            },
          ],
        },
      },
    ]);
    await expect(
      googleAdapter.listModels({ apiKey: KEY }, { fetch }),
    ).resolves.toEqual(['gemini-2.5-flash']);
  });
});
