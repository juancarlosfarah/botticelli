// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Agent } from './protocol';

/**
 * What each provider should receive, written after the providers' own API
 * documentation and docs/language-models.md, without any of the app's code.
 */
export type Turn = { role: 'assistant' | 'user'; content: string };

export type ExpectedRequest = {
  provider: string;
  path: string;
  /** The header with the key, and those that the API needs. */
  headers: Record<string, string>;
  body: Record<string, unknown>;
  /** The parameters sent, under the provider's own names. */
  parameters: Record<string, number>;
  /** Whether a turn of the user had to be added before the first message. */
  opened: boolean;
};

/** The turn that providers get which let nobody but the user begin. */
export const OPENING = '(The participant has joined the conversation.)';

/** The parameters that are set, under these names. */
const named = (
  { temperature, topP, maxTokens }: Record<string, number | undefined>,
  names: { topP: string; maxTokens: string },
): Record<string, number> => ({
  ...(temperature === undefined ? {} : { temperature }),
  ...(topP === undefined ? {} : { [names.topP]: topP }),
  ...(maxTokens === undefined ? {} : { [names.maxTokens]: maxTokens }),
});

/** Turns that alternate, beginning with the user's. */
function alternating(turns: Turn[]): {
  opened: boolean;
  turns: { role: Turn['role']; texts: string[] }[];
} {
  const opened = turns[0]?.role !== 'user';
  const all: Turn[] = opened
    ? [{ role: 'user', content: OPENING }, ...turns]
    : turns;
  const merged: { role: Turn['role']; texts: string[] }[] = [];
  for (const { role, content } of all) {
    const last = merged[merged.length - 1];
    if (last?.role === role) last.texts.push(content);
    else merged.push({ role, texts: [content] });
  }
  return { opened, turns: merged };
}

/** The request for the next message, from the prompt layers and the turns. */
export function expectedRequest(
  { provider, model, baseUrl, parameters = {} }: Agent['model'],
  layers: string[],
  turns: Turn[],
  apiKey: string,
): ExpectedRequest {
  if (provider === 'anthropic') {
    const sent = {
      max_tokens: 16_000,
      ...named(parameters, { topP: 'top_p', maxTokens: 'max_tokens' }),
    };
    const { opened, turns: messages } = alternating(turns);
    const blocks = (texts: string[]): unknown[] =>
      texts.map((text) => ({ type: 'text', text }));
    return {
      provider,
      path: '/v1/messages',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: {
        model,
        ...(layers.length ? { system: blocks(layers) } : {}),
        messages: messages.map(({ role, texts }) => ({
          role,
          content: blocks(texts),
        })),
        ...sent,
      },
      parameters: sent,
      opened,
    };
  }

  if (provider === 'google') {
    const sent = named(parameters, {
      topP: 'topP',
      maxTokens: 'maxOutputTokens',
    });
    const { opened, turns: contents } = alternating(turns);
    const parts = (texts: string[]): unknown[] =>
      texts.map((text) => ({ text }));
    return {
      provider,
      path: `/v1beta/models/${model}:generateContent`,
      headers: { 'x-goog-api-key': apiKey },
      body: {
        ...(layers.length
          ? { systemInstruction: { parts: parts(layers) } }
          : {}),
        contents: contents.map(({ role, texts }) => ({
          role: role === 'assistant' ? 'model' : 'user',
          parts: parts(texts),
        })),
        ...(Object.keys(sent).length ? { generationConfig: sent } : {}),
      },
      parameters: sent,
      opened,
    };
  }

  const compatible = provider === 'openai-compatible';
  const sent = named(parameters, {
    topP: 'top_p',
    maxTokens: compatible ? 'max_tokens' : 'max_completion_tokens',
  });
  return {
    provider,
    path: compatible
      ? `${new URL(baseUrl as string).pathname}/chat/completions`
      : '/v1/chat/completions',
    headers: { authorization: `Bearer ${apiKey}` },
    body: {
      model,
      messages: [
        ...layers.map((content) => ({ role: 'system', content })),
        ...turns,
      ],
      ...sent,
    },
    parameters: sent,
    opened: false,
  };
}
