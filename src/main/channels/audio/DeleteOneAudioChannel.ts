// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcChannel } from '@main/interfaces/IpcChannel';
import { isFileId } from '@main/utils/path';
import { deleteRecordingFiles } from '@main/utils/recordings';
import { DELETE_ONE_AUDIO_CHANNEL } from '@shared/channels';
import { DeleteOneAudioParams } from '@shared/interfaces/Audio';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { AppDataSource } from '../../data-source';
import { Audio } from '../../entity/Audio';

export class DeleteOneAudioChannel implements IpcChannel {
  getName(): string {
    return DELETE_ONE_AUDIO_CHANNEL;
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<DeleteOneAudioParams>,
  ): Promise<void> {
    log.debug(`delete one audio channel`);
    log.debug(`handling ${this.getName()}...`);

    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    if (!request.params) {
      event.sender.send(request.responseChannel, {});
      return;
    }

    const { audioId } = request.params;
    // the id names the files to delete: keep it to the recordings folder
    if (!isFileId(audioId)) {
      log.warn(`[${this.getName()}] refused an invalid recording id`);
      event.sender.send(request.responseChannel, {
        deleted: [],
        error: 'Invalid recording id.',
      });
      return;
    }

    const deleted = await deleteRecordingFiles(audioId);
    await AppDataSource.manager.delete(Audio, { id: audioId });
    event.sender.send(request.responseChannel, { deleted });
  }
}
