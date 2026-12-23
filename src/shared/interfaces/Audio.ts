// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { Message } from './Message';

/** A recording of what a participant has said. */
export interface Audio {
  id: string;
  /** Its file, which only the main process can read. */
  blobPath: string;
  transcription: string;
}

export type PostOneAudioParams = {
  exchangeId: string;
  blobBuffer: ArrayBuffer;
};

export type GenerateAudioTranscriptionParams = {
  blobPath: string;
  exchangeId: string;
  participantId: string;
  audioId: string;
};

export type PostManyAudiosParams = {
  message: Pick<Message, 'id'>;
  savedAudios: Pick<Audio, 'id'>[];
};

export type DeleteOneAudioParams = {
  audioId: string;
};
