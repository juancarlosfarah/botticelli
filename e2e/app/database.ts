// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import sqlite3 from 'sqlite3';

export type Row = Record<string, string | number | null>;

/** Reads the app's SQLite file directly, so that nothing the app says is trusted. */
export class Database {
  constructor(private readonly file: string) {}

  /** The rows of a query, with names as they are in the file. */
  all<T = Row>(sql: string, ...values: unknown[]): Promise<T[]> {
    return new Promise((resolve, reject) => {
      const database = new sqlite3.Database(
        this.file,
        sqlite3.OPEN_READONLY,
        (failure) => {
          if (failure) reject(failure);
        },
      );
      // wait if the app is writing
      database.configure('busyTimeout', 5_000);
      database.all(sql, values, (failure, rows) => {
        database.close();
        if (failure) reject(failure);
        else resolve(rows as T[]);
      });
    });
  }
}
