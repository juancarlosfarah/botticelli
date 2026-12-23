// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';

/**
 * Deletes a folder that an app has used. Windows keeps such a folder locked
 * for a moment after the app has ended, so this tries for up to 20 seconds.
 */
export const deleteFolder = (folder: string): void =>
  fs.rmSync(folder, {
    recursive: true,
    force: true,
    maxRetries: 20,
    retryDelay: 100,
  });

/** Deletes the run's temporary folder, also after tests that broke off. */
export default function cleanUp(): void {
  const folder = process.env.E2E_FOLDERS;
  if (folder?.includes('botticelli-e2e-')) deleteFolder(folder);
}
