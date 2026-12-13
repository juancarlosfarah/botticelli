// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DEFAULT_BASE_URLS, ProviderKind } from '../../../shared/llm/providers';
import { ProviderError, requestJson } from '../http';
import { toTurns } from './turns';
import type { AdapterResult, ProviderAdapter } from './types';

type GenerateContentResponse = {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
  modelVersion?: string;
};

type ModelList = {
  models?: { name?: string; supportedGenerationMethods?: string[] }[];
};

const baseUrl = DEFAULT_BASE_URLS[ProviderKind.Google];

// the key goes in a header, never in the URL, so that it cannot end up in logs
const headers = (apiKey: string | null): Record<string, string> => ({
  'content-type': 'application/json',
  ...(apiKey ? { 'x-goog-api-key': apiKey } : {}),
});

const modelPath = (model: string): string =>
  `models/${encodeURIComponent(model.replace(/^models\//, ''))}`;

/** Google's Gemini API (generateContent). */
export const googleAdapter: ProviderAdapter = {
  async complete({ settings, apiKey, messages }, http): Promise<AdapterResult> {
    const { system, turns, notes } = toTurns(messages);
    const { temperature, topP, maxTokens } = settings.parameters ?? {};
    const parameters: Record<string, number> = {};
    if (temperature !== undefined) parameters.temperature = temperature;
    if (topP !== undefined) parameters.topP = topP;
    if (maxTokens !== undefined) parameters.maxOutputTokens = maxTokens;

    const response = await requestJson<GenerateContentResponse>(
      `${baseUrl}/${modelPath(settings.model)}:generateContent`,
      {
        method: 'POST',
        headers: headers(apiKey),
        body: {
          ...(system.length
            ? { systemInstruction: { parts: system.map((text) => ({ text })) } }
            : {}),
          contents: turns.map(({ role, texts }) => ({
            role: role === 'assistant' ? 'model' : 'user',
            parts: texts.map((text) => ({ text })),
          })),
          ...(Object.keys(parameters).length
            ? { generationConfig: parameters }
            : {}),
        },
      },
      http,
    );

    const blocked = response.promptFeedback?.blockReason;
    if (blocked) {
      throw new ProviderError(`The prompt was blocked (${blocked}).`);
    }
    const candidate = response.candidates?.[0];
    const content = (candidate?.content?.parts ?? [])
      .filter((part) => !part.thought && typeof part.text === 'string')
      .map((part) => part.text)
      .join('');
    if (
      !content &&
      candidate?.finishReason &&
      candidate.finishReason !== 'STOP'
    ) {
      throw new ProviderError(
        `The model returned no text (finish reason: ${candidate.finishReason}).`,
      );
    }
    if (!candidate) {
      throw new ProviderError('The provider returned no answer.');
    }
    return {
      content,
      responseModel: response.modelVersion,
      parameters,
      notes,
    };
  },

  async listModels({ apiKey }, http): Promise<string[]> {
    const response = await requestJson<ModelList>(
      `${baseUrl}/models?pageSize=1000`,
      { method: 'GET', headers: headers(apiKey) },
      http,
    );
    return (response.models ?? [])
      .filter((model) =>
        (model.supportedGenerationMethods ?? []).includes('generateContent'),
      )
      .map((model) => model.name?.replace(/^models\//, ''))
      .filter((id): id is string => typeof id === 'string');
  },
};
