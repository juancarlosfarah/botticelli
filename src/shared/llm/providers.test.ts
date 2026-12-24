// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import {
  LEGACY_MODEL_SETTINGS,
  ProviderKind,
  checkParameters,
  credentialIdFor,
  describeModelSettings,
  isProviderKind,
  normalizeBaseUrl,
  requiresApiKey,
  resolveModelSettings,
  sanitizeParameters,
} from './providers';

describe('resolveModelSettings', () => {
  it('keeps the earlier behaviour (OpenAI) for agents without a provider', () => {
    expect(resolveModelSettings({})).toEqual({
      ...LEGACY_MODEL_SETTINGS,
      parameters: {},
    });
    expect(resolveModelSettings(null).provider).toBe(ProviderKind.OpenAI);
    // the model can be known without its provider
    expect(resolveModelSettings({ model: ' gpt-4o ' })).toEqual({
      provider: ProviderKind.OpenAI,
      model: 'gpt-4o',
      parameters: {},
    });
    expect(resolveModelSettings({ model: ' ' }).model).toBe(
      'gpt-4o-2024-11-20',
    );
  });

  it.each([
    ['openai', 'OpenAI · gpt-4o-2024-11-20'],
    ['anthropic', 'Anthropic · claude-opus-5-5'],
    ['google', 'Google Gemini · gemini-2.5-flash'],
    // which models there are depends on the server
    ['openai-compatible', 'OpenAI-compatible (http://localhost:11434/v1) · '],
  ])('suggests a model of %s when none is given', (provider, name) => {
    const settings = resolveModelSettings({ provider, model: ' ' });
    expect(describeModelSettings(settings)).toBe(name);
  });

  it('keeps the model and valid parameters, dropping invalid ones', () => {
    expect(
      resolveModelSettings({
        provider: 'google',
        model: ' gemini-2.5-pro ',
        parameters: { temperature: 0.4, topP: 3, maxTokens: 2.5 },
        baseUrl: 'http://ignored.example',
      }),
    ).toEqual({
      provider: ProviderKind.Google,
      model: 'gemini-2.5-pro',
      parameters: { temperature: 0.4 },
    });
  });

  it('normalises the base URL of OpenAI-compatible servers', () => {
    expect(
      resolveModelSettings({
        provider: 'openai-compatible',
        model: 'llama3.1',
        baseUrl: 'http://localhost:11434/v1/?x=1#y',
      }).baseUrl,
    ).toBe('http://localhost:11434/v1');
    for (const baseUrl of [undefined, null, ' ']) {
      expect(
        resolveModelSettings({
          provider: 'openai-compatible',
          model: 'x',
          baseUrl,
        }).baseUrl,
      ).toBe('http://localhost:11434/v1');
    }
  });
});

describe('sanitizeParameters', () => {
  it('accepts numbers given as strings and enforces ranges', () => {
    expect(
      sanitizeParameters({ temperature: '1.2', topP: '0.9', maxTokens: '512' }),
    ).toEqual({ temperature: 1.2, topP: 0.9, maxTokens: 512 });
    expect(
      sanitizeParameters({ temperature: -1, topP: 1.5, maxTokens: 0 }),
    ).toEqual({});
    // left empty, a parameter is not 0
    expect(
      sanitizeParameters({ temperature: '', topP: ' ', maxTokens: null }),
    ).toEqual({});
    expect(sanitizeParameters('nonsense')).toEqual({});
  });
});

describe('checkParameters', () => {
  it('accepts what applies, and nothing at all', () => {
    for (const parameters of [
      undefined,
      null,
      {},
      { temperature: '', topP: null, maxTokens: undefined },
      { temperature: 0, topP: 0, maxTokens: 1 },
      { temperature: 2, topP: 1, maxTokens: 100_000 },
      { temperature: '1.2', topP: '0.9', maxTokens: '512' },
    ]) {
      expect(() => checkParameters(parameters)).not.toThrow();
    }
  });

  it('refuses a value outside of its range, and says which', () => {
    for (const temperature of [-0.1, 2.1, 'warm', NaN]) {
      expect(() => checkParameters({ temperature })).toThrow(/temperature/i);
    }
    for (const topP of [-0.1, 1.01]) {
      expect(() => checkParameters({ topP })).toThrow(/top p/i);
    }
    for (const maxTokens of [0, -1, 1.5]) {
      expect(() => checkParameters({ maxTokens })).toThrow(/max tokens/i);
    }
  });
});

describe('normalizeBaseUrl', () => {
  it('rejects other protocols, credentials and invalid URLs', () => {
    expect(() => normalizeBaseUrl('file:///etc/passwd')).toThrow(/http/);
    for (const who of ['user:pw', 'user', ':pw']) {
      expect(() => normalizeBaseUrl(`https://${who}@example.com/v1`)).toThrow(
        /user name or password/,
      );
    }
    expect(() => normalizeBaseUrl('not a url')).toThrow(/not a valid URL/);
  });

  it('forgives what comes along with a copied address', () => {
    // a space that does not break, as pages have it
    expect(normalizeBaseUrl('\u00a0https://example.com/v1//\u00a0')).toBe(
      'https://example.com/v1',
    );
  });
});

describe('credentials', () => {
  it('stores one key per hosted provider and one per compatible server', () => {
    expect(credentialIdFor(ProviderKind.OpenAI, 'http://ignored')).toBe(
      'openai',
    );
    expect(credentialIdFor(ProviderKind.OpenAICompatible)).toBe(
      'openai-compatible:http://localhost:11434/v1',
    );
    expect(
      credentialIdFor(ProviderKind.OpenAICompatible, 'https://llm.example/v1/'),
    ).toBe('openai-compatible:https://llm.example/v1');
  });

  it('needs a key for hosted providers only', () => {
    expect(requiresApiKey(ProviderKind.Anthropic)).toBe(true);
    expect(requiresApiKey(ProviderKind.OpenAICompatible)).toBe(false);
  });
});

it('recognises providers and describes settings', () => {
  expect(isProviderKind('google')).toBe(true);
  expect(isProviderKind('gemini')).toBe(false);
  expect(
    describeModelSettings({
      provider: ProviderKind.OpenAICompatible,
      model: 'llama3.1',
      baseUrl: 'http://localhost:11434/v1',
    }),
  ).toBe('OpenAI-compatible (http://localhost:11434/v1) · llama3.1');
  // the address of another provider says nothing about this one
  expect(
    describeModelSettings({
      provider: ProviderKind.Google,
      model: 'gemini-2.5-flash',
      baseUrl: 'http://localhost:11434/v1',
    }),
  ).toBe('Google Gemini · gemini-2.5-flash');
});
