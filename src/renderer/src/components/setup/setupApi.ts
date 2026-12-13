// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  CHECK_FOR_UPDATES_CHANNEL,
  DOWNLOAD_VOICE_MODEL_CHANNEL,
  GET_UPDATE_CHANNEL,
  INSTALL_UPDATE_CHANNEL,
  SET_APP_PREFERENCES_CHANNEL,
  UPDATES_CHANGED_CHANNEL,
  UPDATES_STATUS_CHANNEL,
  VOICE_MODEL_PROGRESS_CHANNEL,
  VOICE_STATUS_CHANNEL,
} from '@shared/channels';
import {
  SetAppPreferencesParams,
  SetupActionResponse,
  UpdatesStatusResponse,
  VoiceModelProgress,
  VoiceStatusResponse,
} from '@shared/interfaces/Setup';

import { IpcService } from '../../services/IpcService';

type Failure = { ok: false; error: string };

/** The main process answers `{ ok: false, error }` when a request fails. */
export const isFailure = (response: unknown): response is Failure =>
  typeof response === 'object' &&
  response !== null &&
  (response as { ok?: unknown }).ok === false;

export const getVoiceStatus = (): Promise<VoiceStatusResponse | Failure> =>
  IpcService.send(VOICE_STATUS_CHANNEL);

export const downloadVoiceModel = (): Promise<SetupActionResponse> =>
  IpcService.send(DOWNLOAD_VOICE_MODEL_CHANNEL);

export const getUpdatesStatus = (): Promise<UpdatesStatusResponse | Failure> =>
  IpcService.send(UPDATES_STATUS_CHANNEL);

export const checkForUpdates = (): Promise<UpdatesStatusResponse | Failure> =>
  IpcService.send(CHECK_FOR_UPDATES_CHANNEL);

export const getUpdate = (): Promise<UpdatesStatusResponse | Failure> =>
  IpcService.send(GET_UPDATE_CHANNEL);

export const installUpdate = (): Promise<SetupActionResponse> =>
  IpcService.send(INSTALL_UPDATE_CHANNEL);

export const setAppPreferences = (
  params: SetAppPreferencesParams,
): Promise<UpdatesStatusResponse | Failure> =>
  IpcService.send(SET_APP_PREFERENCES_CHANNEL, { params });

/** Calls `listener` with each progress report of the model download. */
export const onVoiceModelProgress = (
  listener: (progress: VoiceModelProgress) => void,
): (() => void) =>
  window.electron.ipcRenderer.on(VOICE_MODEL_PROGRESS_CHANNEL, (progress) =>
    listener(progress as VoiceModelProgress),
  );

/** Calls `listener` whenever the state of updates changes. */
export const onUpdatesChanged = (
  listener: (status: UpdatesStatusResponse) => void,
): (() => void) =>
  window.electron.ipcRenderer.on(UPDATES_CHANGED_CHANNEL, (status) =>
    listener(status as UpdatesStatusResponse),
  );
