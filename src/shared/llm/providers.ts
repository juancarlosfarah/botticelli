// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Language model providers. Botticelli is model-agnostic: every Interviewer
 * and Evaluator names a provider, a model and optional sampling parameters,
 * and calls go through the adapter for that provider.
 */
export enum ProviderKind {
  OpenAI = 'openai',
  Anthropic = 'anthropic',
  Google = 'google',
  /** Any server that implements OpenAI's Chat Completions API (e.g. Ollama). */
  OpenAICompatible = 'openai-compatible',
}

export const PROVIDER_KINDS: readonly ProviderKind[] = Object.freeze([
  ProviderKind.OpenAI,
  ProviderKind.Anthropic,
  ProviderKind.Google,
  ProviderKind.OpenAICompatible,
]);

export const PROVIDER_LABELS: Record<ProviderKind, string> = {
  [ProviderKind.OpenAI]: 'OpenAI',
  [ProviderKind.Anthropic]: 'Anthropic',
  [ProviderKind.Google]: 'Google Gemini',
  [ProviderKind.OpenAICompatible]: 'OpenAI-compatible',
};

/** Model suggested when a provider is first chosen; any model ID can be entered. */
export const DEFAULT_MODELS: Record<ProviderKind, string> = {
  [ProviderKind.OpenAI]: 'gpt-4o-2024-11-20',
  [ProviderKind.Anthropic]: 'claude-opus-5-5',
  [ProviderKind.Google]: 'gemini-2.5-flash',
  [ProviderKind.OpenAICompatible]: '',
};

export const DEFAULT_BASE_URLS: Record<ProviderKind, string> = {
  [ProviderKind.OpenAI]: 'https://api.openai.com/v1',
  [ProviderKind.Anthropic]: 'https://api.anthropic.com/v1',
  [ProviderKind.Google]: 'https://generativelanguage.googleapis.com/v1beta',
  // Ollama's OpenAI-compatible endpoint
  [ProviderKind.OpenAICompatible]: 'http://localhost:11434/v1',
};

/** Optional sampling parameters; anything left out uses the provider's default. */
export type ModelParameters = {
  temperature?: number;
  topP?: number;
  maxTokens?: number;
};

export type ModelSettings = {
  provider: ProviderKind;
  model: string;
  parameters?: ModelParameters;
  /** Only for OpenAI-compatible servers. */
  baseUrl?: string | null;
};

/**
 * What agents created before providers were configurable use: OpenAI and the
 * model the app had hard-coded.
 */
export const LEGACY_MODEL_SETTINGS: Readonly<ModelSettings> = Object.freeze({
  provider: ProviderKind.OpenAI,
  model: 'gpt-4o-2024-11-20',
});

export const isProviderKind = (value: unknown): value is ProviderKind =>
  typeof value === 'string' &&
  (PROVIDER_KINDS as readonly string[]).includes(value);

/** Whether calls to this provider need an API key. */
export const requiresApiKey = (provider: ProviderKind): boolean =>
  provider !== ProviderKind.OpenAICompatible;

const finite = (value: unknown): number | undefined => {
  const number = typeof value === 'string' ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number)
    ? number
    : undefined;
};

/** Keeps only valid parameters (temperature 0–2, top-p 0–1, max tokens ≥ 1). */
export function sanitizeParameters(raw: unknown): ModelParameters {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const input = raw as Record<string, unknown>;
  const parameters: ModelParameters = {};
  const temperature = finite(input.temperature);
  if (temperature !== undefined && temperature >= 0 && temperature <= 2) {
    parameters.temperature = temperature;
  }
  const topP = finite(input.topP);
  if (topP !== undefined && topP >= 0 && topP <= 1) {
    parameters.topP = topP;
  }
  const maxTokens = finite(input.maxTokens);
  if (
    maxTokens !== undefined &&
    Number.isInteger(maxTokens) &&
    maxTokens >= 1
  ) {
    parameters.maxTokens = maxTokens;
  }
  return parameters;
}

/**
 * Normalises the base URL of an OpenAI-compatible server: http(s) only,
 * without credentials, query, fragment or trailing slashes.
 * Throws on anything else.
 */
export function normalizeBaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('The base URL is not a valid URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('The base URL must start with http:// or https://.');
  }
  if (url.username || url.password) {
    throw new Error(
      'The base URL must not contain a user name or password; enter the key in the API key field.',
    );
  }
  const path = url.pathname.replace(/\/+$/, '');
  return `${url.protocol}//${url.host}${path}`;
}

/**
 * Completes stored or partial settings with defaults. Agents without a
 * provider keep the behaviour of earlier versions (see LEGACY_MODEL_SETTINGS).
 */
export function resolveModelSettings(
  partial: {
    provider?: unknown;
    model?: unknown;
    parameters?: unknown;
    baseUrl?: unknown;
  } | null = null,
): ModelSettings {
  if (!partial || !isProviderKind(partial.provider)) {
    const model =
      typeof partial?.model === 'string' && partial.model.trim()
        ? partial.model.trim()
        : LEGACY_MODEL_SETTINGS.model;
    return {
      provider: LEGACY_MODEL_SETTINGS.provider,
      model,
      parameters: sanitizeParameters(partial?.parameters),
    };
  }
  const provider = partial.provider;
  const model =
    typeof partial.model === 'string' && partial.model.trim()
      ? partial.model.trim()
      : DEFAULT_MODELS[provider];
  const settings: ModelSettings = {
    provider,
    model,
    parameters: sanitizeParameters(partial.parameters),
  };
  if (provider === ProviderKind.OpenAICompatible) {
    settings.baseUrl = normalizeBaseUrl(
      typeof partial.baseUrl === 'string' && partial.baseUrl.trim()
        ? partial.baseUrl
        : DEFAULT_BASE_URLS[provider],
    );
  }
  return settings;
}

/**
 * The key under which a provider's API key is stored: one per hosted
 * provider, one per OpenAI-compatible server.
 */
export function credentialIdFor(
  provider: ProviderKind,
  baseUrl?: string | null,
): string {
  if (provider === ProviderKind.OpenAICompatible) {
    return `${provider}:${normalizeBaseUrl(
      baseUrl || DEFAULT_BASE_URLS[provider],
    )}`;
  }
  return provider;
}

/** Human-readable name of a model setting, e.g. "Anthropic · claude-opus-5-5". */
export function describeModelSettings(settings: ModelSettings): string {
  const where =
    settings.provider === ProviderKind.OpenAICompatible && settings.baseUrl
      ? ` (${settings.baseUrl})`
      : '';
  return `${PROVIDER_LABELS[settings.provider]}${where} · ${settings.model}`;
}
