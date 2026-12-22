// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import log from 'electron-log/main';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { QueryFailedError } from 'typeorm';
import { afterAll, describe, expect, it } from 'vitest';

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

// TypeORM's error holds the values it failed to save in `parameters`: here,
// what a participant wrote
describe('a failed save, as electron-log writes it to its file', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'botticelli-log-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('names the error but not the values that were to be saved', () => {
    // a logger of the main process's kind, writing to a file of its own
    const logger = log.create({ logId: 'failed-save' }) as typeof log;
    logger.transports.console.level = false;
    logger.transports.file.resolvePathFn = (): string =>
      path.join(dir, 'main.log');
    configureLog(logger, { isPackaged: true });

    const content = 'what the participant wrote';
    const error = new QueryFailedError(
      'INSERT INTO "message"("content", "exchangeId") VALUES (?, ?)',
      [content, 'exchange-1'],
      new Error(
        'SQLITE_CONSTRAINT: NOT NULL constraint failed: message.senderId',
      ),
    );
    logger.error('Error posting message:', error);

    const written = readFileSync(path.join(dir, 'main.log'), 'utf8');
    expect(written).toContain('NOT NULL constraint failed');
    expect(written).not.toContain(content);
  });
});
