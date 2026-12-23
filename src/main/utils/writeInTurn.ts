// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { EntityManager } from 'typeorm';

const WRITES = [
  'save',
  'insert',
  'update',
  'upsert',
  'delete',
  'remove',
  'transaction',
] as const;

/**
 * Lets a manager, and the repositories that use it, write one thing after the
 * other. TypeORM has a single connection to SQLite, and puts what is saved
 * while a transaction is open into that transaction: it would seem to be stored
 * before it is, and be lost if the other change fails.
 *
 * What runs inside a transaction has to use the manager that it is given. This
 * one would wait for the end of that transaction.
 */
export function writeInTurn(
  manager: Pick<EntityManager, (typeof WRITES)[number]>,
): void {
  let last: Promise<unknown> = Promise.resolve();
  for (const name of WRITES) {
    const write = manager[name] as (...args: unknown[]) => Promise<unknown>;
    const inTurn = (...args: unknown[]): Promise<unknown> => {
      const turn = last.then(() => write.apply(manager, args));
      last = turn.catch(() => undefined);
      return turn;
    };
    Object.assign(manager, { [name]: inTurn });
  }
}
