// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import files from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  deleteRecordingFiles,
  deleteWithRecordings,
  deletionsDone,
} from './recordings';

const mocks = vi.hoisted(() => ({
  userData: '',
  /** The recordings that the database knows. */
  ids: [] as string[],
  error: vi.fn(),
}));
vi.mock('electron', () => ({
  app: { getPath: (): string => mocks.userData },
}));
vi.mock('electron-log/main', () => ({ default: { error: mocks.error } }));
vi.mock('../entity/Audio', () => ({ Audio: class {} }));
vi.mock('../data-source', () => ({
  AppDataSource: {
    manager: {
      find: async (): Promise<object[]> => mocks.ids.map((id) => ({ id })),
    },
  },
}));

let folder: string;
const put = (...names: string[]): void => {
  for (const name of names) {
    const file = path.join(folder, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'something');
  }
};
/** Everything in there, the folders too. */
const left = (): string[] =>
  fs
    .readdirSync(folder, { recursive: true })
    .map((name) => String(name).split(path.sep).join('/'))
    .sort();

beforeEach(() => {
  mocks.userData = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-audio-'));
  folder = path.join(mocks.userData, 'saved_audios');
  fs.mkdirSync(folder);
  mocks.ids = ['a-1', 'b-1'];
  mocks.error.mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(mocks.userData, { recursive: true, force: true });
});

const allOf = (id: string): string[] => [
  `${id}.webm`,
  `${id}_resampled.wav`,
  `${id}_resampled.wav.txt`,
  `${id}.input`,
];

describe('the files of a recording', () => {
  it('are deleted, with the folder of its reply if nothing else is there', async () => {
    put(...allOf('a-1'), ...allOf('a-11'));
    put('reply-1/a-1.webm', 'reply-2/a-1.webm', 'reply-2/b-1.webm');
    fs.mkdirSync(path.join(folder, 'reply-3'));
    const deleted = await deleteRecordingFiles(['a-1', 'nothing']);
    expect(deleted.sort()).toEqual(
      [...allOf('a-1'), 'reply-1/a-1.webm', 'reply-2/a-1.webm']
        .map((name) => path.join(folder, name))
        .sort(),
    );
    expect(left()).toEqual(
      [...allOf('a-11'), 'reply-2', 'reply-2/b-1.webm', 'reply-3'].sort(),
    );
  });

  it('are deleted as far as possible', async () => {
    put(...allOf('a-1'), 'reply-1/a-1.webm');
    vi.spyOn(files, 'unlink').mockRejectedValueOnce(new Error('EBUSY'));
    await expect(deleteRecordingFiles(['a-1'])).rejects.toThrow('EBUSY');
    expect(left()).toHaveLength(1);
  });

  it('are looked for once, however many recordings there are', async () => {
    const ids = Array.from({ length: 30 }, (_, i) => `id-${i}`);
    put(...ids.map((id) => `reply-${id}/${id}.webm`));
    const readdir = vi.spyOn(files, 'readdir');
    await deleteRecordingFiles(ids);
    expect(left()).toEqual([]);
    expect(readdir.mock.calls.length).toBeLessThanOrEqual(ids.length + 2);
  });
});

describe('what is deleted from the database', () => {
  it('takes the files of its recordings along', async () => {
    put('a-1.webm', 'b-1.webm', 'unknown.webm');
    const remove = async (): Promise<string> => {
      mocks.ids = ['b-1'];
      return 'done';
    };
    expect(await deleteWithRecordings(remove)).toBe('done');
    expect(left()).toEqual(['b-1.webm', 'unknown.webm']);
  });

  it('is gone even if a file cannot be deleted, and the log says so', async () => {
    put('a-1.webm');
    const failure = new Error('EBUSY');
    vi.spyOn(files, 'unlink').mockRejectedValue(failure);
    await deleteWithRecordings(async () => (mocks.ids = []));
    expect(mocks.error).toHaveBeenCalledWith(
      'a file of a recording could not be deleted:',
      failure,
    );
  });

  it('costs no look at the files if it had no recordings', async () => {
    const readdir = vi.spyOn(files, 'readdir');
    await deleteWithRecordings(async () => undefined);
    expect(readdir).not.toHaveBeenCalled();
  });

  it('waits for what is being deleted already, and the app for all of it', async () => {
    put('a-1.webm', 'b-1.webm');
    const steps: string[] = [];
    const remove = (id: string) => async (): Promise<void> => {
      steps.push(`${id} begins`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      mocks.ids = mocks.ids.filter((other) => other !== id);
      steps.push(`${id} ends`);
    };
    const refused = deleteWithRecordings(async () => {
      throw new Error('This is still in use.');
    });
    void deleteWithRecordings(remove('a-1'));
    void deleteWithRecordings(remove('b-1'));
    await deletionsDone();
    expect(steps).toEqual(['a-1 begins', 'a-1 ends', 'b-1 begins', 'b-1 ends']);
    expect(left()).toEqual([]);
    await expect(refused).rejects.toThrow('This is still in use.');
  });
});
