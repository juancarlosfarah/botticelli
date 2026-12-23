// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  DELETE_ONE_AUDIO_CHANNEL,
  GENERATE_AUDIO_TRANSCRIPTION_CHANNEL,
  POST_AUDIOS_CHANNEL,
  POST_ONE_AUDIO_CHANNEL,
} from '@shared/channels';
import {
  Audio,
  DeleteOneAudioParams,
  GenerateAudioTranscriptionParams,
  PostManyAudiosParams,
  PostOneAudioParams,
} from '@shared/interfaces/Audio';
import { PostOneMessageParams } from '@shared/interfaces/Message';
import log from 'electron-log/renderer';

import { IpcService } from '../../services/IpcService';
import { checked, found } from '../../services/answers';
import { AppDispatch } from '../../store';
import { saveNewMessage, updateMessage } from './MessagesSlice';

/** Something that a participant has said, and can send. */
export type Recording = {
  /** The id of its entry in the database. */
  id: string;
  /** The file in which the main process has stored it. */
  blobPath: string;
  /** What a player on the page plays. */
  url: string;
};

export async function storeRecording(
  exchangeId: string,
  blob: Blob,
): Promise<Recording> {
  const { id, blobPath } = found(
    await IpcService.send<Audio, PostOneAudioParams>(POST_ONE_AUDIO_CHANNEL, {
      params: { exchangeId, blobBuffer: await blob.arrayBuffer() },
    }),
  );
  return { id, blobPath, url: URL.createObjectURL(blob) };
}

export async function deleteRecording({ id, url }: Recording): Promise<void> {
  URL.revokeObjectURL(url);
  await IpcService.send<unknown, DeleteOneAudioParams>(
    DELETE_ONE_AUDIO_CHANNEL,
    { params: { audioId: id } },
  );
}

/** What was said. These are the participant's words: they are not logged. */
export const transcribe = async (
  { id, blobPath }: Recording,
  of: { exchangeId: string; participantId: string },
): Promise<string> =>
  checked(
    await IpcService.send<
      string | { error: string },
      GenerateAudioTranscriptionParams
    >(GENERATE_AUDIO_TRANSCRIPTION_CHANNEL, {
      params: { ...of, blobPath, audioId: id },
    }),
  );

/** Sends a reply, and stores which recordings belong to it. */
export const sendRecordings =
  (recordings: Recording[], reply: PostOneMessageParams) =>
  async (dispatch: AppDispatch): Promise<void> => {
    const message = await dispatch(saveNewMessage(reply)).unwrap();
    dispatch(
      updateMessage({
        id: message.id,
        changes: { recordings: recordings.map(({ url }) => url) },
      }),
    );
    try {
      await IpcService.send<unknown, PostManyAudiosParams>(
        POST_AUDIOS_CHANNEL,
        {
          params: {
            message: { id: message.id },
            savedAudios: recordings.map(({ id }) => ({ id })),
          },
        },
      );
    } catch (error) {
      // the reply is stored, so there is nothing that a participant could do
      log.error('the recordings of a reply could not be linked to it:', error);
    }
  };
