// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import log from 'electron-log/main';
import fs from 'fs/promises';
import path from 'path';

import { AppDataSource } from '../data-source';
import { Audio } from '../entity/Audio';
import { getUserAudioPath } from './path';

/**
 * Deletes the files of a recording: as it was made, the WAV that was made of
 * it, the text that was understood, and the copy in the folder of its reply.
 * Answers with those that there were.
 */
export async function deleteRecordingFiles(id: string): Promise<string[]> {
  const base = getUserAudioPath();
  const replies = (await fs.readdir(base, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => path.join(base, name));
  const files = [
    path.join(base, `${id}.webm`),
    path.join(base, `${id}_resampled.wav`),
    path.join(base, `${id}_resampled.wav.txt`),
    ...replies.map((folder) => path.join(folder, `${id}.webm`)),
  ];
  const deleted: string[] = [];
  for (const file of files) {
    try {
      await fs.unlink(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      continue;
    }
    deleted.push(file);
    // the folder of a reply goes with its last recording
    const folder = path.dirname(file);
    if (folder !== base && !(await fs.readdir(folder)).length) {
      await fs.rmdir(folder);
    }
  }
  return deleted;
}

const idsOfRecordings = async (): Promise<string[]> =>
  (await AppDataSource.manager.find(Audio, { select: { id: true } })).map(
    ({ id }) => id,
  );

/**
 * Deletes something from the database, and then the files of the recordings
 * that have gone with it. Files that the database does not know stay: they
 * may belong to another one.
 */
export async function deleteWithRecordings<T>(
  remove: () => Promise<T>,
): Promise<T> {
  const before = await idsOfRecordings();
  const result = await remove();
  const left = new Set(await idsOfRecordings());
  for (const id of before.filter((id) => !left.has(id))) {
    try {
      await deleteRecordingFiles(id);
    } catch (error) {
      // it is gone for the researcher: only the log can say so
      log.error(
        `the files of the recording ${id} could not be deleted:`,
        error,
      );
    }
  }
  return result;
}
