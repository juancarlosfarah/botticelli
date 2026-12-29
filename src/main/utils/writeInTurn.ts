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

type Manager = Pick<EntityManager, (typeof WRITES)[number] | 'connection'>;

/**
 * Ends the transaction of a write that failed, if TypeORM could not. When the
 * disk is full, SQLite ends it by itself, and TypeORM takes it for open from
 * then on: what is written later would seem to be stored, and be lost when the
 * app is quit.
 */
async function endTransaction({ connection }: Manager): Promise<void> {
  const runner = connection.createQueryRunner();
  if (runner.isTransactionActive) {
    await runner.query('ROLLBACK').catch(() => undefined);
    Object.assign(runner, { isTransactionActive: false, transactionDepth: 0 });
  }
}

/**
 * Lets a manager, and the repositories that use it, write one thing after the
 * other. TypeORM has a single connection to SQLite, and puts what is saved
 * while a transaction is open into that transaction: it would seem to be stored
 * before it is, and be lost if the other change fails.
 *
 * What runs inside a transaction has to use the manager that it is given. This
 * one would wait for the end of that transaction.
 */
export function writeInTurn(manager: Manager): void {
  let last: Promise<unknown> = Promise.resolve();
  for (const name of WRITES) {
    const write = manager[name] as (...args: unknown[]) => Promise<unknown>;
    const inTurn = (...args: unknown[]): Promise<unknown> => {
      const turn = last.then(() => write.apply(manager, args));
      last = turn.catch(() => endTransaction(manager));
      return turn;
    };
    Object.assign(manager, { [name]: inTurn });
  }
}
