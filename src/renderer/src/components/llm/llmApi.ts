// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  DELETE_LLM_CREDENTIAL_CHANNEL,
  LLM_PROVIDERS_STATUS_CHANNEL,
  SAVE_LLM_CREDENTIAL_CHANNEL,
  TEST_LLM_CONNECTION_CHANNEL,
} from '@shared/channels';
import {
  CredentialChangeResponse,
  DeleteCredentialParams,
  ProvidersStatusResponse,
  SaveCredentialParams,
  TestConnectionParams,
  TestConnectionResponse,
} from '@shared/interfaces/Llm';

import { IpcService } from '../../services/IpcService';

// API keys are sent to the main process, which encrypts and keeps them; they
// are never sent back to the renderer.

export const getProvidersStatus = (): Promise<ProvidersStatusResponse> =>
  IpcService.send<ProvidersStatusResponse, void>(LLM_PROVIDERS_STATUS_CHANNEL);

export const saveCredential = (
  params: SaveCredentialParams,
): Promise<CredentialChangeResponse> =>
  IpcService.send<CredentialChangeResponse, SaveCredentialParams>(
    SAVE_LLM_CREDENTIAL_CHANNEL,
    { params },
  );

export const deleteCredential = (
  params: DeleteCredentialParams,
): Promise<CredentialChangeResponse> =>
  IpcService.send<CredentialChangeResponse, DeleteCredentialParams>(
    DELETE_LLM_CREDENTIAL_CHANNEL,
    { params },
  );

export const testConnection = (
  params: TestConnectionParams,
): Promise<TestConnectionResponse> =>
  IpcService.send<TestConnectionResponse, TestConnectionParams>(
    TEST_LLM_CONNECTION_CHANNEL,
    { params },
  );
