// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { ModelSettings } from '../../../shared/llm/providers';
import type { ChatMessage } from '../../../shared/quiet/promptLayers';
import type { HttpOptions } from '../http';

export type AdapterRequest = {
  settings: ModelSettings;
  apiKey: string | null;
  messages: ChatMessage[];
};

export type AdapterResult = {
  content: string;
  /** The model the provider reports having used, if it says. */
  responseModel?: string;
  /** Sampling fields sent to the provider, in the provider's own names. */
  parameters: Record<string, number>;
  /** Changes made to fit the provider's API, recorded with the message. */
  notes: string[];
};

export type Connection = {
  baseUrl?: string | null;
  apiKey: string | null;
};

export type ProviderAdapter = {
  complete(request: AdapterRequest, http: HttpOptions): Promise<AdapterResult>;
  /** Lists the models available to this key; used to test a connection. */
  listModels(connection: Connection, http: HttpOptions): Promise<string[]>;
};
