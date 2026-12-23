// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  PROVIDER_LABELS,
  ProviderKind,
  credentialIdFor,
  requiresApiKey,
  resolveModelSettings,
} from '../../shared/llm/providers';
import { ChatMessage } from '../../shared/quiet/promptLayers';
import { ADAPTERS } from './adapters';
import { FetchLike, HttpOptions, ProviderError, defaultFetch } from './http';

export type CompletionOutcome = {
  content: string;
  provider: string;
  model: string;
  /** The model the provider reports, when it differs from the requested one. */
  responseModel?: string;
  /** Sampling fields sent, in the provider's own names. */
  parameters: Record<string, number | string | boolean | null>;
  /** Base URL of an OpenAI-compatible server. */
  baseUrl?: string;
  /** Changes made to fit the provider's API. */
  notes?: string[];
};

/** The agent whose language model answers (an Interviewer or an Evaluator). */
export type LlmAgent = {
  id?: string;
  name?: string;
  provider?: string | null;
  model?: string | null;
  parameters?: unknown;
  baseUrl?: string | null;
};

export type Complete = (
  agent: LlmAgent,
  messages: ChatMessage[],
) => Promise<CompletionOutcome>;

/** Looks up the API key stored for a credential id (see credentialIdFor). */
export type ApiKeyLookup = (
  credentialId: string,
  provider: ProviderKind,
) => Promise<string | null>;

export class MissingApiKeyError extends ProviderError {
  constructor(provider: ProviderKind) {
    super(
      `No API key is saved for ${PROVIDER_LABELS[provider]}. Add one in Settings → Language model providers.`,
    );
    this.name = 'MissingApiKeyError';
  }
}

export type CompleteDependencies = {
  getApiKey: ApiKeyLookup;
  fetch?: FetchLike;
  sleep?: HttpOptions['sleep'];
  timeoutMs?: number;
};

/** Builds a Complete function that calls each agent's configured provider. */
export function createComplete({
  getApiKey,
  fetch = defaultFetch,
  sleep,
  timeoutMs,
}: CompleteDependencies): Complete {
  return async (agent, messages) => {
    const settings = resolveModelSettings(agent);
    const apiKey = await getApiKey(
      credentialIdFor(settings.provider, settings.baseUrl),
      settings.provider,
    );
    if (!apiKey && requiresApiKey(settings.provider)) {
      throw new MissingApiKeyError(settings.provider);
    }

    const result = await ADAPTERS[settings.provider].complete(
      { settings, apiKey, messages },
      { fetch, sleep, timeoutMs },
    );
    // an empty message would stay in the conversation, and some providers
    // refuse every later request that holds one
    if (!result.content.trim()) {
      throw new ProviderError('The model returned no text.');
    }

    return {
      content: result.content,
      provider: settings.provider,
      model: settings.model,
      ...(result.responseModel && result.responseModel !== settings.model
        ? { responseModel: result.responseModel }
        : {}),
      parameters: result.parameters,
      ...(settings.baseUrl ? { baseUrl: settings.baseUrl } : {}),
      ...(result.notes.length ? { notes: result.notes } : {}),
    };
  };
}

/** Lists the models a provider offers with the given key (connection test). */
export async function listModels(
  provider: ProviderKind,
  connection: { baseUrl?: string | null; apiKey: string | null },
  {
    fetch = defaultFetch,
    sleep,
  }: Partial<Pick<CompleteDependencies, 'fetch' | 'sleep'>> = {},
): Promise<string[]> {
  if (!connection.apiKey && requiresApiKey(provider)) {
    throw new MissingApiKeyError(provider);
  }
  return ADAPTERS[provider].listModels(connection, {
    fetch,
    sleep,
    timeoutMs: 30_000,
    retries: 0,
  });
}

let defaultComplete: Complete | null = null;

/** Calls the agent's provider with the API key from the credential store. */
export const complete: Complete = async (agent, messages) => {
  if (!defaultComplete) {
    // imported lazily: the credential store needs Electron
    const { getApiKey } = await import('../credentials');
    defaultComplete = createComplete({ getApiKey });
  }
  return defaultComplete(agent, messages);
};
