// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import os from 'os';
import path from 'path';
import { DataSource, type EntityManager, EntitySchema } from 'typeorm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { writeInTurn } from './writeInTurn';

/** Writes that take a moment, and note when they begin and end. */
function slowManager(): { manager: EntityManager; seen: string[] } {
  const seen: string[] = [];
  const write =
    (name: string) =>
    async (what: string): Promise<string> => {
      seen.push(`${name} ${what}`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (what === 'nothing') throw new Error('The disk is full.');
      seen.push(`${what} is stored`);
      return `the ${what}`;
    };
  const writes = Object.fromEntries(
    [
      'save',
      'insert',
      'update',
      'upsert',
      'delete',
      'remove',
      'transaction',
    ].map((name) => [name, write(name)]),
  );
  const connection = { createQueryRunner: (): object => ({}) };
  const manager = { ...writes, connection } as unknown as EntityManager;
  return { manager, seen };
}

describe('writeInTurn', () => {
  it('begins a write when the one before has ended', async () => {
    const { manager, seen } = slowManager();
    writeInTurn(manager);
    const answers = await Promise.all([
      manager.save('reply'),
      manager.update('Exchange' as never, 'id', {}),
      manager.transaction('import' as never, (async () => null) as never),
      manager.delete('Message' as never, 'id'),
    ]);
    expect(answers).toEqual([
      'the reply',
      'the Exchange',
      'the import',
      'the Message',
    ]);
    expect(seen).toEqual([
      'save reply',
      'reply is stored',
      'update Exchange',
      'Exchange is stored',
      'transaction import',
      'import is stored',
      'delete Message',
      'Message is stored',
    ]);
  });

  it('goes on after a write that failed, and says which one it was', async () => {
    const { manager, seen } = slowManager();
    writeInTurn(manager);
    const first = manager.insert('nothing' as never, {});
    const second = manager.save('reply');
    await expect(first).rejects.toThrow('The disk is full.');
    await expect(second).resolves.toBe('the reply');
    expect(seen).toEqual(['insert nothing', 'save reply', 'reply is stored']);
  });
});

describe('writeInTurn, after a write that failed', () => {
  const Reply = new EntitySchema<{ id: number; content: string | null }>({
    name: 'reply',
    columns: {
      id: { type: 'integer', primary: true, generated: true },
      content: { type: 'text' },
    },
  });
  let folder: string;
  let app: DataSource;
  const open = (): Promise<DataSource> =>
    new DataSource({
      type: 'sqlite',
      database: path.join(folder, 'database.sqlite'),
      synchronize: true,
      entities: [Reply],
    }).initialize();
  const save = (...contents: (string | null)[]): Promise<unknown> =>
    app.manager.save(
      Reply,
      contents.map((content) => ({ content })),
    );
  const refuse = (): Promise<unknown> =>
    app.manager.transaction(async (inside) => {
      await inside.save(Reply, { content: 'refused' });
      throw new Error('This cannot be imported.');
    });
  /** What the file holds, whatever the app believes. */
  const stored = async (): Promise<unknown[]> => {
    const another = await open();
    const replies = await another.manager.find(Reply);
    await another.destroy();
    return replies.map(({ content }) => content);
  };

  beforeEach(async () => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-turns-'));
    app = await open();
    writeInTurn(app.manager);
  });
  afterEach(async () => {
    await app.destroy();
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it('stores for good what follows a full disk', async () => {
    // no file can be made smaller than it is: this leaves no room in it
    await app.query('PRAGMA max_page_count = 1');
    await expect(save('long '.repeat(2_000))).rejects.toThrow('SQLITE_FULL');
    await app.query('PRAGMA max_page_count = 1000000');
    // both or none
    await expect(save('a boat', null)).rejects.toThrow('NOT NULL');
    await expect(refuse()).rejects.toThrow('This cannot be imported.');
    await save('a heron');
    expect(await stored()).toEqual(['a heron']);
  });

  it('takes back what could not be taken back at first', async () => {
    vi.spyOn(app.createQueryRunner(), 'rollbackTransaction').mockRejectedValue(
      new Error('SQLITE_IOERR'),
    );
    await expect(refuse()).rejects.toThrow('This cannot be imported.');
    await save('a heron');
    expect(await stored()).toEqual(['a heron']);
  });
});
