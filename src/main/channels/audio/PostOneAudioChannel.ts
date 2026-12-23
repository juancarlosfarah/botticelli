// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcChannel } from '@main/interfaces/IpcChannel';
import { getUserAudioPath } from '@main/utils/path';
import { POST_ONE_AUDIO_CHANNEL } from '@shared/channels';
import { PostOneAudioHandlerParams } from '@shared/interfaces/Audio';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { randomUUID } from 'crypto';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';
import * as fs from 'fs';

import { AppDataSource } from '../../data-source';
import { Audio } from '../../entity/Audio';
import { Exchange } from '../../entity/Exchange';
import { findOne } from '../../utils/findOne';
import { deleteRecordingFiles } from '../../utils/recordings';

async function saveAudio(
  arrayBuffer: ArrayBuffer,
  filename: string,
): Promise<string> {
  const buffer = Buffer.from(arrayBuffer);

  const safeName = filename.endsWith('.webm') ? filename : `${filename}.webm`;
  const filePath = getUserAudioPath(safeName);

  return new Promise<string>((resolve, reject) => {
    fs.mkdir(getUserAudioPath(), { recursive: true }, (err) => {
      if (err) {
        return reject(err);
      }
      fs.writeFile(filePath, buffer, (err) => {
        if (err) {
          reject(err);
        } else {
          resolve(filePath);
        }
      });
    });
  });
}

export class PostOneAudioChannel implements IpcChannel {
  getName(): string {
    return POST_ONE_AUDIO_CHANNEL;
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<PostOneAudioHandlerParams>,
  ): Promise<void> {
    log.debug(`post one audio channel`);
    log.debug(`handling ${this.getName()}...`);

    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    if (!request.params) {
      event.sender.send(request.responseChannel, {});
      return;
    }

    const { exchangeId, blobBuffer } = request.params;

    const exchange = await findOne(Exchange, { id: exchangeId });
    if (!exchange) {
      throw new Error('Exchange Not Found');
    }

    // the file comes first, so that no entry leads nowhere
    const audio = new Audio();
    audio.id = randomUUID();
    audio.exchange = exchange;
    audio.transcription = '';
    audio.blobPath = await saveAudio(blobBuffer, `${audio.id}.webm`);
    try {
      await AppDataSource.manager.save(audio);
    } catch (error) {
      await deleteRecordingFiles(audio.id);
      throw error;
    }

    const saved = await findOne(Audio, { id: audio.id });
    event.sender.send(request.responseChannel, instanceToPlain(saved));
  }
}
