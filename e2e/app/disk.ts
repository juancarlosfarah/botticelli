// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';

/**
 * Every file in a folder, by its path in there, but no links. The app may be
 * deleting some at the same time. So this never looks at a file again after
 * it has read the list, and a folder that has gone meanwhile is empty.
 */
export function filesIn(folder: string): string[] {
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(folder, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  return entries
    .flatMap((entry) => {
      if (!entry.isDirectory()) return entry.isFile() ? [entry.name] : [];
      return filesIn(path.join(folder, entry.name)).map((file) =>
        path.join(entry.name, file),
      );
    })
    .sort();
}

/** What is in a file, or `null` if the app has deleted it meanwhile. */
export function contentOf(file: string): Buffer | null {
  try {
    return fs.readFileSync(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return null;
  }
}
