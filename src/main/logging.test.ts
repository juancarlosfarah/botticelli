// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { configureLog } from './logging';

type Logger = Parameters<typeof configureLog>[0];
type Hook = Logger['hooks'][number];

const newLogger = (): Logger =>
  ({
    hooks: [] as Hook[],
    transports: { file: { level: 'silly' } },
  }) as unknown as Logger;

describe('configureLog', () => {
  it('writes no debug lines to the log file of an installed copy', () => {
    const logger = newLogger();
    configureLog(logger, { isPackaged: true });
    expect(logger.transports.file.level).toBe('info');
  });

  it('keeps every level in development', () => {
    const logger = newLogger();
    configureLog(logger, { isPackaged: false });
    expect(logger.transports.file.level).toBe('silly');
  });

  it('redacts API keys in everything it logs', () => {
    const logger = newLogger();
    configureLog(logger, { isPackaged: true });
    const [redact] = logger.hooks;
    const message = redact({
      data: ['Incorrect API key provided: sk-proj-abcdefghijklmnop1234'],
      date: new Date(0),
      level: 'warn',
    });
    expect(message && message.data).toEqual([
      'Incorrect API key provided: [redacted]',
    ]);
  });
});
