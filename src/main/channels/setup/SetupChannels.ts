// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  CHECK_FOR_UPDATES_CHANNEL,
  DOWNLOAD_VOICE_MODEL_CHANNEL,
  GET_UPDATE_CHANNEL,
  INSTALL_UPDATE_CHANNEL,
  SET_APP_PREFERENCES_CHANNEL,
  UPDATES_STATUS_CHANNEL,
  VOICE_MODEL_PROGRESS_CHANNEL,
  VOICE_STATUS_CHANNEL,
} from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import {
  SetAppPreferencesParams,
  SetupActionResponse,
  UpdatesStatusResponse,
  VoiceStatusResponse,
} from '@shared/interfaces/Setup';
import { reasonOf } from '@shared/redact';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { IpcChannel } from '../../interfaces/IpcChannel';
import { writePreferences } from '../../preferences';
import {
  checkForUpdates,
  getUpdate,
  installUpdate,
  preferencesFile,
  updatesStatus,
} from '../../updates';
import {
  currentVoiceTools,
  downloadWhisperModel,
  isDownloading,
} from '../../voice';
import { WHISPER_MODEL } from '../../voice/model';

/** Answers on the request's response channel, with `{ ok: false, error }` on failure. */
abstract class SetupChannel<Params, Response> implements IpcChannel {
  abstract getName(): string;
  protected abstract respond(
    params: Params | undefined,
    event: IpcMainEvent,
  ): Promise<Response>;

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<Params>,
  ): Promise<void> {
    const { responseChannel } = request;
    let response: Response | { ok: false; error: string };
    try {
      response = await this.respond(request?.params, event);
    } catch (error) {
      const text = reasonOf(error);
      log.warn(`${this.getName()} failed: ${text}`);
      response = { ok: false, error: text };
    }
    event.sender.send(responseChannel, response);
  }
}

/** Which speech-to-text tools this copy of the app has. */
export class VoiceStatusChannel extends SetupChannel<
  void,
  VoiceStatusResponse
> {
  getName(): string {
    return VOICE_STATUS_CHANNEL;
  }

  protected async respond(): Promise<VoiceStatusResponse> {
    return {
      ...currentVoiceTools().status,
      modelSize: WHISPER_MODEL.size,
      downloading: isDownloading(),
    };
  }
}

/** Downloads the Whisper model, sending progress on its own channel. */
export class DownloadVoiceModelChannel extends SetupChannel<
  void,
  SetupActionResponse
> {
  getName(): string {
    return DOWNLOAD_VOICE_MODEL_CHANNEL;
  }

  protected async respond(
    _params: void,
    event: IpcMainEvent,
  ): Promise<SetupActionResponse> {
    let sentAt = 0;
    await downloadWhisperModel((progress) => {
      const now = Date.now();
      if (now - sentAt < 200 && progress.received < progress.total) return;
      sentAt = now;
      if (!event.sender.isDestroyed()) {
        event.sender.send(VOICE_MODEL_PROGRESS_CHANNEL, progress);
      }
    });
    return { ok: true };
  }
}

export class UpdatesStatusChannel extends SetupChannel<
  void,
  UpdatesStatusResponse
> {
  getName(): string {
    return UPDATES_STATUS_CHANNEL;
  }

  protected async respond(): Promise<UpdatesStatusResponse> {
    return updatesStatus();
  }
}

export class CheckForUpdatesChannel extends SetupChannel<
  void,
  UpdatesStatusResponse
> {
  getName(): string {
    return CHECK_FOR_UPDATES_CHANNEL;
  }

  protected respond(): Promise<UpdatesStatusResponse> {
    return checkForUpdates();
  }
}

/** Downloads the new version, or opens its page. */
export class GetUpdateChannel extends SetupChannel<
  void,
  UpdatesStatusResponse
> {
  getName(): string {
    return GET_UPDATE_CHANNEL;
  }

  protected respond(): Promise<UpdatesStatusResponse> {
    return getUpdate();
  }
}

export class InstallUpdateChannel extends SetupChannel<
  void,
  SetupActionResponse
> {
  constructor(private readonly beforeQuit: () => void) {
    super();
  }

  getName(): string {
    return INSTALL_UPDATE_CHANNEL;
  }

  protected async respond(): Promise<SetupActionResponse> {
    installUpdate(this.beforeQuit);
    return { ok: true };
  }
}

export class SetAppPreferencesChannel extends SetupChannel<
  SetAppPreferencesParams,
  UpdatesStatusResponse
> {
  getName(): string {
    return SET_APP_PREFERENCES_CHANNEL;
  }

  protected async respond(
    params: SetAppPreferencesParams | undefined,
  ): Promise<UpdatesStatusResponse> {
    if (typeof params?.checkForUpdates !== 'boolean') {
      throw new Error('Unknown preference.');
    }
    writePreferences(preferencesFile(), {
      checkForUpdates: params.checkForUpdates,
    });
    return updatesStatus();
  }
}
