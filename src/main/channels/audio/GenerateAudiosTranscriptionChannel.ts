// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcChannel } from '@main/interfaces/IpcChannel';
import { GENERATE_AUDIO_TRANSCRIPTION_CHANNEL } from '@shared/channels';
import { GenerateAudioTranscriptionParams } from '@shared/interfaces/Audio';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { AppDataSource } from '../../data-source';
import { Audio } from '../../entity/Audio';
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

    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    const blobPath = request?.params?.blobPath;
    const exchangeId = request?.params?.exchangeId;
    const participantId = request?.params?.participantId;
    const audioId = request?.params?.audioId;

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
      const detail = err instanceof Error ? err.message : String(err);
      log.error(`[${this.getName()}] Transcription failed: ${detail}`);
      event.sender.send(request.responseChannel, {
        error: 'Transcription failed',
        detail,
      });
    }
  }
}
