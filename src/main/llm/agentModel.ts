// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  ModelParameters,
  checkParameters,
  isProviderKind,
  resolveModelSettings,
} from '../../shared/llm/providers';

export type ModelColumns = {
  provider: string;
  model: string;
  parameters: ModelParameters;
  baseUrl: string | null;
};

/**
 * Validates the language model settings sent with an Interviewer or an
 * Evaluator. Returns undefined when no provider is given (nothing to change);
 * throws with a message for the user when the settings are invalid.
 */
export function modelColumnsFrom(params: {
  provider?: unknown;
  model?: unknown;
  parameters?: unknown;
  baseUrl?: unknown;
}): ModelColumns | undefined {
  if (params.provider === undefined || params.provider === null) {
    return undefined;
  }
  if (!isProviderKind(params.provider)) {
    throw new Error(
      `Unknown language model provider: ${String(params.provider)}`,
    );
  }
  checkParameters(params.parameters);
  const settings = resolveModelSettings(params);
  return {
    provider: settings.provider,
    model: settings.model,
    parameters: settings.parameters ?? {},
    baseUrl: settings.baseUrl ?? null,
  };
}
