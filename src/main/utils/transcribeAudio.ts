// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import log from 'electron-log/main';
import fs from 'fs';
import path from 'path';

import { currentVoiceTools } from '../voice';
import { transcribeFile } from '../voice/transcribe';
import { getUserAudioPath, isFileId } from './path';

/**
 * Transcribes a recording with the speech-to-text tools of this copy of the
 * app. The 16 kHz WAV stays next to the recording as `<audioId>_resampled.wav`,
 * where saving the message and deleting the recording expect it.
 *
 * Transcripts are participants' words: they are returned, never logged.
 */
export const transcribeAudio = async ({
  blobPath,
  audioId,
}: {
  blobPath: string;
  audioId: string;
}): Promise<string> => {
  const { paths, status } = currentVoiceTools();
  if (!status.available) {
    throw new Error(
      `Voice input is not set up: ${status.missing.join(
        ', ',
      )} missing. Open Settings, then Set up Botticelli.`,
    );
  }
  // both come from the renderer: keep them to the recordings folder
  const folder = getUserAudioPath();
  const input = path.resolve(blobPath);
  const inside = path.relative(folder, input);
  if (!isFileId(audioId)) {
    throw new Error('Invalid recording id.');
  }
  if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) {
    throw new Error('The recording is not in the recordings folder.');
  }
  if (!fs.existsSync(input)) {
    throw new Error('The recording was not found.');
  }

  const started = Date.now();
  const text = await transcribeFile({
    ...paths,
    input,
    wavPath: path.join(folder, `${audioId}_resampled.wav`),
  });
  log.info(
    `[voice] transcribed a recording in ${Date.now() - started} ms (${
      text.length
    } characters)`,
  );
  return text;
};
