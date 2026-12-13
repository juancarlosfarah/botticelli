// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  DELETE_LLM_CREDENTIAL_CHANNEL,
  LLM_PROVIDERS_STATUS_CHANNEL,
  SAVE_LLM_CREDENTIAL_CHANNEL,
  TEST_LLM_CONNECTION_CHANNEL,
} from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import {
  CredentialChangeResponse,
  DeleteCredentialParams,
  ProviderStatus,
  ProvidersStatusResponse,
  SaveCredentialParams,
  TestConnectionParams,
  TestConnectionResponse,
} from '@shared/interfaces/Llm';
import {
  DEFAULT_BASE_URLS,
  PROVIDER_KINDS,
  ProviderKind,
  credentialIdFor,
  isProviderKind,
  normalizeBaseUrl,
} from '@shared/llm/providers';
import { redactSecrets } from '@shared/redact';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import {
  credentialStore,
  getApiKey,
  secureStorageAvailable as isSecureStorageAvailable,
} from '../../credentials';
import { IpcChannel } from '../../interfaces/IpcChannel';
import { listModels } from '../../llm/complete';

// these channels receive API keys: never log their requests

const COMPATIBLE_PREFIX = `${ProviderKind.OpenAICompatible}:`;

const failure = (error: unknown): { ok: false; error: string } => ({
  ok: false,
  error: redactSecrets(error instanceof Error ? error.message : String(error)),
});

/** Validates the provider (and base URL) sent by the renderer. */
function target(
  params: { provider?: unknown; baseUrl?: unknown } | undefined,
): {
  provider: ProviderKind;
  baseUrl?: string;
  credentialId: string;
} {
  if (!params || !isProviderKind(params.provider)) {
    throw new Error('Unknown language model provider.');
  }
  const provider = params.provider;
  if (provider !== ProviderKind.OpenAICompatible) {
    return { provider, credentialId: credentialIdFor(provider) };
  }
  const baseUrl = normalizeBaseUrl(
    typeof params.baseUrl === 'string' && params.baseUrl.trim()
      ? params.baseUrl
      : DEFAULT_BASE_URLS[provider],
  );
  return {
    provider,
    baseUrl,
    credentialId: credentialIdFor(provider, baseUrl),
  };
}

abstract class LlmChannel<Params, Response> implements IpcChannel {
  abstract getName(): string;
  protected abstract respond(params: Params | undefined): Promise<Response>;

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<Params>,
  ): Promise<void> {
    const responseChannel =
      request?.responseChannel || `${this.getName()}:response`;
    let response: Response | { ok: false; error: string };
    try {
      response = await this.respond(request?.params);
    } catch (error) {
      response = failure(error);
      log.warn(`${this.getName()} failed: ${response.error}`);
    }
    event.sender.send(responseChannel, response);
  }
}

/** Which providers have a saved key (never the keys themselves). */
export class GetLlmProvidersStatusChannel extends LlmChannel<
  void,
  ProvidersStatusResponse
> {
  getName(): string {
    return LLM_PROVIDERS_STATUS_CHANNEL;
  }

  protected async respond(): Promise<ProvidersStatusResponse> {
    const secureStorageAvailable = isSecureStorageAvailable();
    let saved: { id: string; updatedAt: string }[] = [];
    let error: string | undefined;
    try {
      saved = await credentialStore().list();
    } catch (cause) {
      error = failure(cause).error;
    }
    const savedById = new Map(saved.map((entry) => [entry.id, entry]));

    const providers: ProviderStatus[] = PROVIDER_KINDS.map((provider) => {
      const baseUrl =
        provider === ProviderKind.OpenAICompatible
          ? DEFAULT_BASE_URLS[provider]
          : undefined;
      const credentialId = credentialIdFor(provider, baseUrl);
      const entry = savedById.get(credentialId);
      return {
        credentialId,
        provider,
        ...(baseUrl ? { baseUrl } : {}),
        saved: Boolean(entry),
        ...(entry ? { updatedAt: entry.updatedAt } : {}),
      };
    });
    // other OpenAI-compatible servers with a saved key
    for (const entry of saved) {
      if (
        entry.id.startsWith(COMPATIBLE_PREFIX) &&
        !providers.some((status) => status.credentialId === entry.id)
      ) {
        providers.push({
          credentialId: entry.id,
          provider: ProviderKind.OpenAICompatible,
          baseUrl: entry.id.slice(COMPATIBLE_PREFIX.length),
          saved: true,
          updatedAt: entry.updatedAt,
        });
      }
    }
    return { providers, secureStorageAvailable, ...(error ? { error } : {}) };
  }
}

/** Saves (encrypts) an API key. */
export class SaveLlmCredentialChannel extends LlmChannel<
  SaveCredentialParams,
  CredentialChangeResponse
> {
  getName(): string {
    return SAVE_LLM_CREDENTIAL_CHANNEL;
  }

  protected async respond(
    params: SaveCredentialParams | undefined,
  ): Promise<CredentialChangeResponse> {
    const { provider, credentialId } = target(params);
    if (typeof params?.apiKey !== 'string' || !params.apiKey.trim()) {
      throw new Error('Enter an API key.');
    }
    await credentialStore().set(credentialId, params.apiKey);
    log.info(`saved an API key for ${provider}`);
    return { ok: true };
  }
}

/** Removes a saved API key. */
export class DeleteLlmCredentialChannel extends LlmChannel<
  DeleteCredentialParams,
  CredentialChangeResponse
> {
  getName(): string {
    return DELETE_LLM_CREDENTIAL_CHANNEL;
  }

  protected async respond(
    params: DeleteCredentialParams | undefined,
  ): Promise<CredentialChangeResponse> {
    const { provider, credentialId } = target(params);
    await credentialStore().delete(credentialId);
    log.info(`removed the API key for ${provider}`);
    return { ok: true };
  }
}

/**
 * Tests a connection by listing the provider's models, with a key that is
 * about to be saved or with the saved one. Listing models costs nothing.
 */
export class TestLlmConnectionChannel extends LlmChannel<
  TestConnectionParams,
  TestConnectionResponse
> {
  getName(): string {
    return TEST_LLM_CONNECTION_CHANNEL;
  }

  protected async respond(
    params: TestConnectionParams | undefined,
  ): Promise<TestConnectionResponse> {
    const { provider, baseUrl, credentialId } = target(params);
    const apiKey =
      typeof params?.apiKey === 'string' && params.apiKey.trim()
        ? params.apiKey.trim()
        : await getApiKey(credentialId, provider);
    const models = await listModels(provider, { baseUrl, apiKey });
    return { ok: true, models };
  }
}
