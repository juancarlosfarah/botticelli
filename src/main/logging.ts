// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import type log from 'electron-log/main';

import { redactValue } from '../shared/redact';

type Logger = Pick<typeof log, 'hooks' | 'transports'>;

/**
 * Sets up the log of the main process, which also writes what the interface
 * logs. Logs can end up in bug reports, so they never hold an API key, and an
 * installed copy writes no debug lines to its log file: debug lines follow
 * single records, and a study's log file should only say what the app did.
 */
export function configureLog(
  logger: Logger,
  { isPackaged }: { isPackaged: boolean },
): void {
  // never write API keys or tokens to the logs
  logger.hooks.push((message) => ({
    ...message,
    data: message.data.map((item) => redactValue(item)),
  }));

  if (isPackaged) {
    logger.transports.file.level = 'info';
  }
}
