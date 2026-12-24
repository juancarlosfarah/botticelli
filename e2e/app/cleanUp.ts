// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';

/** Waits without letting anything else run. */
const sleep = (ms: number): unknown =>
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Deletes a folder that an app has used. Windows keeps such a folder locked
 * for a moment after the app has ended, so this tries for up to 20 seconds.
 * The `maxRetries` of `rmSync` are of no use for this: they leave out empty
 * folders, and the app's working folder often is one.
 */
export function deleteFolder(folder: string): void {
  const until = Date.now() + 20_000;
  for (;;) {
    try {
      fs.rmSync(folder, { recursive: true, force: true });
      return;
    } catch (error) {
      if (Date.now() > until) throw error;
      sleep(100);
    }
  }
}

/** Deletes the run's temporary folder, also after tests that broke off. */
export default function cleanUp(): void {
  const folder = process.env.E2E_FOLDERS;
  if (folder?.includes('botticelli-e2e-')) deleteFolder(folder);
}
