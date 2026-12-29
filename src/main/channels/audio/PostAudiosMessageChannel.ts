// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { Message } from '@main/entity/Message';
import { getUserAudioPath } from '@main/utils/path';
import { POST_AUDIOS_CHANNEL } from '@shared/channels';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';
import fs from 'fs/promises';
import path from 'path';

import { PostManyAudiosParams } from '../../../shared/interfaces/Audio';
import { IpcRequest } from '../../../shared/interfaces/IpcRequest';
import { AppDataSource } from '../../data-source';
import { Audio } from '../../entity/Audio';
import { IpcChannel } from '../../interfaces/IpcChannel';
import { findOne } from '../../utils/findOne';

/** Moves what was made of a recording into the folder of its reply. */
async function moveAudioFile(
  audioId: string,
  messageId: string,
): Promise<string> {
  const source = getUserAudioPath(`${audioId}_resampled.wav`);
  const target = getUserAudioPath(path.join(messageId, `${audioId}.webm`));
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.copyFile(source, target);
  try {
    await fs.unlink(source);
  } catch (error) {
    log.warn('a file that is no longer needed could not be deleted:', error);
  }
  return target;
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
      try {
        audio.blobPath = await moveAudioFile(id, reply.id);
        await AppDataSource.manager.save(audio);
      } catch (error) {
        log.error(`the recording ${id} could not be copied:`, error);
      }
      audios.push(audio);
    }

    // the message is the participant's words: log its id only
    log.debug(`kept ${audios.length} recordings with message ${reply?.id}`);

    event.sender.send(request.responseChannel, instanceToPlain(audios));
  }
}
