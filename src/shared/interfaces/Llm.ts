// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { ProviderKind } from '../llm/providers';

/** Whether a key is saved for a provider; never the key itself. */
export type ProviderStatus = {
  credentialId: string;
  provider: ProviderKind;
  /** For OpenAI-compatible servers. */
  baseUrl?: string;
  saved: boolean;
  updatedAt?: string;
};

export type ProvidersStatusResponse = {
  providers: ProviderStatus[];
  secureStorageAvailable: boolean;
  error?: string;
};

export type SaveCredentialParams = {
  provider: ProviderKind;
  baseUrl?: string;
  apiKey: string;
};

export type DeleteCredentialParams = {
  provider: ProviderKind;
  baseUrl?: string;
};

export type TestConnectionParams = {
  provider: ProviderKind;
  baseUrl?: string;
  /** A key to test before saving it; otherwise the saved key is used. */
  apiKey?: string;
};

export type TestConnectionResponse =
  | { ok: true; models: string[] }
  | { ok: false; error: string };

export type CredentialChangeResponse =
  | { ok: true }
  | { ok: false; error: string };
