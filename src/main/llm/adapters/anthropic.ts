// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DEFAULT_BASE_URLS, ProviderKind } from '../../../shared/llm/providers';
import { ProviderError, requestJson } from '../http';
import { toTurns } from './turns';
import type { AdapterResult, ProviderAdapter } from './types';

// The Anthropic TypeScript SDK needs Node.js 20 or later, and the Electron
// version this app ships runs Node.js 18, so the Messages API is called
// directly. Switch to `@anthropic-ai/sdk` once Electron is upgraded.
const API_VERSION = '2023-06-01';
const DEFAULT_MAX_TOKENS = 16000;

type MessageResponse = {
  model?: string;
  content?: { type?: string; text?: string }[];
  stop_reason?: string | null;
  stop_details?: { category?: string | null } | null;
};

type ModelList = { data?: { id?: string }[] };

const headers = (apiKey: string | null): Record<string, string> => ({
  'content-type': 'application/json',
  'anthropic-version': API_VERSION,
  ...(apiKey ? { 'x-api-key': apiKey } : {}),
});

const baseUrl = DEFAULT_BASE_URLS[ProviderKind.Anthropic];

/** Anthropic's Messages API. */
export const anthropicAdapter: ProviderAdapter = {
  async complete({ settings, apiKey, messages }, http): Promise<AdapterResult> {
    const { system, turns, notes } = toTurns(messages);
    const { temperature, topP, maxTokens } = settings.parameters ?? {};

    // max_tokens is required by the Messages API
    const parameters: Record<string, number> = {
      max_tokens: maxTokens ?? DEFAULT_MAX_TOKENS,
    };
    // recent models reject sampling parameters, so they are sent only when set
    if (temperature !== undefined) parameters.temperature = temperature;
    if (topP !== undefined) parameters.top_p = topP;

    const response = await requestJson<MessageResponse>(
      `${baseUrl}/messages`,
      {
        method: 'POST',
        headers: headers(apiKey),
        body: {
          model: settings.model,
          ...(system.length
            ? { system: system.map((text) => ({ type: 'text', text })) }
            : {}),
          messages: turns.map(({ role, texts }) => ({
            role,
            content: texts.map((text) => ({ type: 'text', text })),
          })),
          ...parameters,
        },
      },
      http,
    );

    if (response.stop_reason === 'refusal') {
      const category = response.stop_details?.category;
      throw new ProviderError(
        `The model declined to respond (refusal${
          category ? `: ${category}` : ''
        }).`,
      );
    }
    const content = (response.content ?? [])
      .filter(
        (block) => block.type === 'text' && typeof block.text === 'string',
      )
      .map((block) => block.text)
      .join('');
    if (!content && response.stop_reason === 'max_tokens') {
      throw new ProviderError(
        'The response reached the maximum number of tokens before any text; raise Max tokens.',
      );
    }
    return { content, responseModel: response.model, parameters, notes };
  },

  async listModels({ apiKey }, http): Promise<string[]> {
    const response = await requestJson<ModelList>(
      `${baseUrl}/models?limit=1000`,
      { method: 'GET', headers: headers(apiKey) },
      http,
    );
    return (response.data ?? [])
      .map((model) => model.id)
      .filter((id): id is string => typeof id === 'string');
  },
};
