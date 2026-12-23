// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { EntityManager } from 'typeorm';
import { describe, expect, it } from 'vitest';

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
  const manager = Object.fromEntries(
    [
      'save',
      'insert',
      'update',
      'upsert',
      'delete',
      'remove',
      'transaction',
    ].map((name) => [name, write(name)]),
  ) as unknown as EntityManager;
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
