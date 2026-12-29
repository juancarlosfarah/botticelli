// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcChannel } from '@main/interfaces/IpcChannel';
import { GENERATE_AUDIO_TRANSCRIPTION_CHANNEL } from '@shared/channels';
import { GenerateAudioTranscriptionParams } from '@shared/interfaces/Audio';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { reasonOf } from '@shared/redact';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { AppDataSource } from '../../data-source';
import { Audio } from '../../entity/Audio';
import { findOne } from '../../utils/findOne';
import { deleteRecordingFiles } from '../../utils/recordings';
import { transcribeAudio } from '../../utils/transcribeAudio';

export class GenerateAudioTranscriptonChannel implements IpcChannel {
  getName(): string {
    return GENERATE_AUDIO_TRANSCRIPTION_CHANNEL;
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<GenerateAudioTranscriptionParams>,
  ): Promise<void> {
    log.debug(`[${this.getName()}] Handling request`);

    const { blobPath, exchangeId, participantId, audioId } =
      request.params ?? {};
    if (!blobPath || !exchangeId || !participantId || !audioId) {
      throw new Error('Missing required parameters');
    }

    try {
      const transcription = await transcribeAudio({ blobPath, audioId });
      await AppDataSource.manager.update(
        Audio,
        { id: audioId },
        { transcription },
      );
      // the transcript is a participant's words: send it, never log it
      event.sender.send(
        request.responseChannel,
        instanceToPlain(transcription),
      );
    } catch (err: unknown) {
      const detail = reasonOf(err);
      log.error(`[${this.getName()}] Transcription failed: ${detail}`);
      event.sender.send(request.responseChannel, {
        error: 'Transcription failed',
        detail,
      });
    }
    // if it was deleted meanwhile, what was written since then goes as well
    if (!(await findOne(Audio, { id: audioId }))) {
      await deleteRecordingFiles([audioId]);
    }
  }
}
