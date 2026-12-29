// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';
import sqlite3 from 'sqlite3';

export type Row = Record<string, string | number | null>;

/** The versions of the app whose databases are in `e2e/databases/`. */
export type EarlierVersion = 'july-2024' | 'june-2025';

/** Makes a file with a database as an earlier version left it. */
export async function writeDatabase(
  file: string,
  version: EarlierVersion,
): Promise<Database> {
  const sql = fs.readFileSync(
    path.join(__dirname, '..', 'databases', `${version}.sql`),
    'utf8',
  );
  await new Promise<void>((resolve, reject) => {
    const database = new sqlite3.Database(file);
    database.exec(sql, (failure) => {
      database.close();
      if (failure) reject(failure);
      else resolve();
    });
  });
  return new Database(file);
}

/**
 * Reads the app's SQLite file directly, so that nothing the app says is
 * trusted.
 */
export class Database {
  constructor(private readonly file: string) {}

  /** Everything in the file, to see that nothing has changed. */
  async everything(): Promise<Record<string, Row[]>> {
    const tables = await this.all<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`,
    );
    const rows: Record<string, Row[]> = {};
    for (const { name } of tables) {
      rows[name] = await this.all(`SELECT * FROM "${name}" ORDER BY rowid`);
    }
    return rows;
  }

  /** The rows of a query, with names as they are in the file. */
  all<T = Row>(sql: string, ...values: unknown[]): Promise<T[]> {
    return this.run<T>(sqlite3.OPEN_READONLY, sql, values);
  }

  /** Changes the file, to what only an earlier version could have left. */
  async change(sql: string, ...values: unknown[]): Promise<void> {
    await this.run(sqlite3.OPEN_READWRITE, sql, values);
  }

  private run<T>(mode: number, sql: string, values: unknown[]): Promise<T[]> {
    return new Promise((resolve, reject) => {
      const database = new sqlite3.Database(this.file, mode, (failure) => {
        if (failure) reject(failure);
      });
      // wait if the app is writing
      database.configure('busyTimeout', 60_000);
      database.all(sql, values, (failure, rows) => {
        database.close();
        if (failure) reject(failure);
        else resolve(rows as T[]);
      });
    });
  }
}
