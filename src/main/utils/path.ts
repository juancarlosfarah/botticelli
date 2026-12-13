// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { app } from 'electron';
import fs from 'fs';
import path from 'path';

/**
 * Returns a safe, writable path inside the user's app data directory.
 * Automatically creates directories if needed.
 */

const SAVED_AUDIOS_DIR_NAME = 'saved_audios';

/**
 * Whether `value` can name a file or folder of the recordings folder: the
 * ids of recordings and messages (UUIDs) can, paths such as `../x` cannot.
 */
export const isFileId = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value);

export function getUserAudioPath(subpath: string = ''): string {
  const base = path.join(app.getPath('userData'), SAVED_AUDIOS_DIR_NAME);
  if (!fs.existsSync(base)) {
    fs.mkdirSync(base, { recursive: true });
  }
  return subpath ? path.join(base, subpath) : base;
}
