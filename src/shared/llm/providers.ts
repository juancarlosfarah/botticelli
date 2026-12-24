// SPDX-FileCopyrightText: 2026 the authors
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

/** Settings that leave nothing open. */
export type ResolvedModelSettings = ModelSettings & {
  parameters: ModelParameters;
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

/** Which values each parameter can have, and what to say about others. */
const PARAMETERS: {
  name: keyof ModelParameters;
  accepts: (value: number) => boolean;
  problem: string;
}[] = [
  {
    name: 'temperature',
    accepts: (value) => value >= 0 && value <= 2,
    problem: 'Temperature must be a number from 0 to 2.',
  },
  {
    name: 'topP',
    accepts: (value) => value >= 0 && value <= 1,
    problem: 'Top P must be a number from 0 to 1.',
  },
  {
    name: 'maxTokens',
    accepts: (value) => Number.isInteger(value) && value >= 1,
    problem: 'Max tokens must be a whole number, at least 1.',
  },
];

/** Keeps only valid parameters (temperature 0–2, top-p 0–1, max tokens ≥ 1). */
export function sanitizeParameters(raw: unknown): ModelParameters {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const input = raw as Record<string, unknown>;
  const parameters: ModelParameters = {};
  for (const { name, accepts } of PARAMETERS) {
    const value = finite(input[name]);
    if (value !== undefined && accepts(value)) {
      parameters[name] = value;
    }
  }
  return parameters;
}

/**
 * Refuses parameters that `sanitizeParameters` would drop, so that nobody
 * believes that they apply. Throws with a message for the user.
 */
export function checkParameters(raw: unknown): void {
  const input = (raw ?? {}) as Record<string, unknown>;
  const valid = sanitizeParameters(raw);
  for (const { name, problem } of PARAMETERS) {
    if ((input[name] ?? '') !== '' && valid[name] === undefined) {
      throw new Error(problem);
    }
  }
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
): ResolvedModelSettings {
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
  const settings: ResolvedModelSettings = {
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
