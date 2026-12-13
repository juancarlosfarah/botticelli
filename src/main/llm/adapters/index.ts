// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ProviderKind } from '../../../shared/llm/providers';
import { anthropicAdapter } from './anthropic';
import { googleAdapter } from './google';
import { openAiAdapter, openAiCompatibleAdapter } from './openai';
import type { ProviderAdapter } from './types';

export const ADAPTERS: Record<ProviderKind, ProviderAdapter> = {
  [ProviderKind.OpenAI]: openAiAdapter,
  [ProviderKind.Anthropic]: anthropicAdapter,
  [ProviderKind.Google]: googleAdapter,
  [ProviderKind.OpenAICompatible]: openAiCompatibleAdapter,
};

export type { AdapterRequest, AdapterResult, ProviderAdapter } from './types';
