// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DEFAULT_BASE_URLS, ProviderKind } from '../../../shared/llm/providers';
import { ProviderError, requestJson } from '../http';
import type { AdapterResult, ProviderAdapter } from './types';

type ChatCompletion = {
  model?: string;
  choices?: {
    message?: { content?: string | null; refusal?: string | null };
    finish_reason?: string;
  }[];
};

type ModelList = { data?: { id?: string }[] };

const headers = (apiKey: string | null): Record<string, string> => ({
  'content-type': 'application/json',
  ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
});

/**
 * OpenAI's Chat Completions API, used for OpenAI itself and for any
 * OpenAI-compatible server (e.g. Ollama) at its own base URL.
 */
function chatCompletions(compatible: boolean): ProviderAdapter {
  const baseUrlOf = (baseUrl?: string | null): string =>
    compatible
      ? baseUrl || DEFAULT_BASE_URLS[ProviderKind.OpenAICompatible]
      : DEFAULT_BASE_URLS[ProviderKind.OpenAI];

  return {
    async complete(
      { settings, apiKey, messages },
      http,
    ): Promise<AdapterResult> {
      const { temperature, topP, maxTokens } = settings.parameters ?? {};
      const parameters: Record<string, number> = {};
      if (temperature !== undefined) parameters.temperature = temperature;
      if (topP !== undefined) parameters.top_p = topP;
      if (maxTokens !== undefined) {
        // OpenAI replaced max_tokens with max_completion_tokens; compatible
        // servers generally still expect max_tokens
        parameters[compatible ? 'max_tokens' : 'max_completion_tokens'] =
          maxTokens;
      }

      const response = await requestJson<ChatCompletion>(
        `${baseUrlOf(settings.baseUrl)}/chat/completions`,
        {
          method: 'POST',
          headers: headers(apiKey),
          body: {
            model: settings.model,
            messages: messages.map(({ role, content }) => ({ role, content })),
            ...parameters,
          },
        },
        http,
      );

      const choice = response.choices?.[0];
      const content = choice?.message?.content ?? '';
      if (!content && choice?.message?.refusal) {
        throw new ProviderError(
          `The model declined to respond: ${choice.message.refusal}`,
        );
      }
      if (!choice) {
        throw new ProviderError('The provider returned no answer.');
      }
      if (!content && choice.finish_reason === 'length') {
        throw new ProviderError(
          'The response reached the maximum number of tokens before any text; raise Max tokens.',
        );
      }
      return {
        content,
        responseModel: response.model,
        parameters,
        notes: [],
      };
    },

    async listModels({ baseUrl, apiKey }, http): Promise<string[]> {
      const response = await requestJson<ModelList>(
        `${baseUrlOf(baseUrl)}/models`,
        { method: 'GET', headers: headers(apiKey) },
        http,
      );
      return (response.data ?? [])
        .map((model) => model.id)
        .filter((id): id is string => typeof id === 'string')
        .sort();
    },
  };
}

export const openAiAdapter = chatCompletions(false);
export const openAiCompatibleAdapter = chatCompletions(true);
