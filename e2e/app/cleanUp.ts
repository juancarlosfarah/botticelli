// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';

/** Deletes the run's temporary folder, also after tests that broke off. */
export default function cleanUp(): void {
  const folder = process.env.E2E_FOLDERS;
  if (folder?.includes('botticelli-e2e-')) {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}
