// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { Message } from '@main/entity/Message';
import { getUserAudioPath } from '@main/utils/path';
import { POST_AUDIOS_CHANNEL } from '@shared/channels';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';
import * as fs from 'fs';
import * as path from 'path';

import { PostManyAudiosParams } from '../../../shared/interfaces/Audio';
import { IpcRequest } from '../../../shared/interfaces/IpcRequest';
import { AppDataSource } from '../../data-source';
import { Audio } from '../../entity/Audio';
import { IpcChannel } from '../../interfaces/IpcChannel';
import { findOne } from '../../utils/findOne';

function moveAudioFile(audioId: string, messageId: string): Promise<string> {
  const initialFilePath = getUserAudioPath(`${audioId}_resampled.wav`);
  log.debug('[moveAudioFile] Looking for:', initialFilePath);
  log.debug('[moveAudioFile] File exists:', fs.existsSync(initialFilePath));
  const targetDir = getUserAudioPath(messageId);

  return new Promise((resolve, reject) => {
    fs.readFile(initialFilePath, (err, buffer) => {
      if (err) {
        log.error('Failed to read source audio:', initialFilePath, err);
        return reject(err);
      }

      fs.mkdir(targetDir, { recursive: true }, (err) => {
        if (err) return reject(err);

        const targetPath = getUserAudioPath(
          path.join(messageId, `${audioId}.webm`),
        );

        fs.writeFile(targetPath, buffer, (err) => {
          if (err) return reject(err);

          // cleanup after copying
          fs.unlink(initialFilePath, (err) => {
            if (err) {
              log.warn('Failed to delete temp resampled file:', err.message);
            }
            resolve(targetPath);
          });
        });
      });
    });
  });
}

export class PostManyAudiosChannel implements IpcChannel {
  getName(): string {
    return POST_AUDIOS_CHANNEL;
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<PostManyAudiosParams>,
  ): Promise<void> {
    // debug
    log.debug(`handling ${this.getName()}...`);

    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    // todo: return error
    if (!request.params) {
      event.sender.send(request.responseChannel, {});
      return;
    }

    const { message, savedAudios } = request.params;

    // debug
    log.debug(`getting audios for message:`, message.id);

    const reply = await findOne(Message, { id: message.id });

    const audios: Audio[] = [];
    for (const { id } of savedAudios) {
      const audio = await findOne(Audio, { id });
      if (!audio || !reply) {
        log.warn(`[${this.getName()}] no such recording or message`);
        continue;
      }
      // which reply it belongs to matters more than where its copy is
      audio.message = reply;
      await AppDataSource.manager.save(audio);
      audio.blobPath = await moveAudioFile(id, reply.id);
      audios.push(await AppDataSource.manager.save(audio));
    }

    // the message is the participant's words: log its id only
    log.debug(`kept ${audios.length} recordings with message ${reply?.id}`);

    event.sender.send(request.responseChannel, instanceToPlain(audios));
  }
}
