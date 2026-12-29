// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import log from 'electron-log/main';
import fs from 'fs/promises';
import path from 'path';

import { AppDataSource } from '../data-source';
import { Audio } from '../entity/Audio';
import { getUserAudioPath } from './path';

/** Deletions wait for one another, and the app waits for the last one. */
let deletions: Promise<unknown> = Promise.resolve();

const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const result = deletions.then(work);
  deletions = result.catch(() => undefined);
  return result;
};

/** Ends when nothing waits to be deleted any more. */
export const deletionsDone = (): Promise<unknown> => deletions;

/**
 * The name of each file of a recording begins with its id: as it was made, the
 * WAV that was made of it, the text that was understood, and the copy in the
 * folder of its reply. Earlier versions kept one more, `<id>.input`.
 */
const recordingOf = (file: string): string => file.split(/[._]/)[0];

async function deleteFiles(ids: string[]): Promise<string[]> {
  const base = getUserAudioPath();
  const replies = (await fs.readdir(base, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => path.join(base, name));
  const unwanted = new Set(ids);
  const deleted: string[] = [];
  const problems: unknown[] = [];
  const failed = (error: unknown): void => void problems.push(error);

  for (const folder of [base, ...replies]) {
    const all = await fs.readdir(folder);
    const files = all.filter((file) => unwanted.has(recordingOf(file)));
    for (const file of files.map((name) => path.join(folder, name))) {
      await fs.unlink(file).then(() => deleted.push(file), failed);
    }
    // the folder of a reply goes with its last recording
    if (folder !== base && all.length && files.length === all.length) {
      await fs.rmdir(folder).catch(failed);
    }
  }
  // one that cannot be deleted does not keep the others
  if (problems.length) throw problems[0];
  return deleted;
}

/** Deletes the files of these recordings, and answers with their paths. */
export const deleteRecordingFiles = (ids: string[]): Promise<string[]> =>
  inTurn(() => deleteFiles(ids));

const idsOfRecordings = async (): Promise<string[]> =>
  (await AppDataSource.manager.find(Audio, { select: { id: true } })).map(
    ({ id }) => id,
  );

/**
 * Deletes something from the database, and then the files of the recordings
 * that have gone with it. Files that the database does not know stay: they
 * may belong to another one.
 */
export const deleteWithRecordings = <T>(remove: () => Promise<T>): Promise<T> =>
  inTurn(async () => {
    const before = await idsOfRecordings();
    const result = await remove();
    const left = new Set(await idsOfRecordings());
    const gone = before.filter((id) => !left.has(id));
    if (gone.length) {
      await deleteFiles(gone).catch((error) =>
        // it is gone for the researcher: only the log can say so
        log.error('a file of a recording could not be deleted:', error),
      );
    }
    return result;
  });
