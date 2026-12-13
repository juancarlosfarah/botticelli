// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ComposedLayer } from './promptLayers';

/**
 * What was sent to the language model to generate a message. Stored with every
 * generated Question so that each one can be audited after the fact: the
 * provider, model and parameters, the prompt layers in the order they were
 * sent, and the messages that formed the conversation history. Credentials
 * are never recorded.
 */
export type GenerationRecord = {
  provider: string;
  /** The model that was requested. */
  model: string;
  /** The model the provider reports having used, when it differs. */
  responseModel?: string;
  parameters: Record<string, number | string | boolean | null>;
  /** Only for custom (OpenAI-compatible) endpoints. */
  baseUrl?: string;
  layers: ComposedLayer[];
  historyMessageIds: string[];
  /** Changes made to fit the provider's API (e.g. an added opening turn). */
  notes?: string[];
  /** ISO 8601 timestamps of the request and of the response. */
  requestedAt: string;
  respondedAt: string;
};
