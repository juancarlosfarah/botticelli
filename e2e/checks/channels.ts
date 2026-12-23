// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { isDeepStrictEqual } from 'util';

import type { App } from '../app/app';
import type { Row } from '../app/database';
import { make } from '../app/make';
import { RESEARCHER } from '../app/screens';
import { expect, test } from '../app/test';
import { covers, expectCase } from '../matrix/matrix';
import { CLOCKS_MS } from './interview';

/**
 * What the tests of the channels between the interface and the main process
 * have in common. They send requests without the interface: some that make
 * sense, and some that do not. The latter may only ever come from a mistake
 * in the interface, but then they must neither change anything, nor be
 * answered with something else, nor stay without an answer.
 */
export type Values = Record<string, unknown>;
export type Check = (app: App) => Promise<void>;

/** The id of something that does not exist. */
export const NOTHING = '00000000-0000-4000-8000-000000000000';

export const byQuery = (id?: string): Values => ({ query: { id } });

/** What `test` needs: a name, details and what to do. */
type Declared = [
  string,
  { annotation: ReturnType<typeof covers> },
  (fixtures: { app: App; sharedApp: App }) => Promise<void>,
];

/**
 * A test for a channel, to be declared with `test(...channel(…))`. It makes
 * all its checks even if one fails.
 */
export function channel(
  name: string,
  checks: Record<string, Check>,
  /** Whether it needs an app of its own, set up by `test.use`. */
  own = false,
): Declared {
  const idOf = (kind: string): string => `channels/${name}/${kind}`;
  const checkAll = async (app: App): Promise<void> => {
    const failures: string[] = [];
    for (const [kind, check] of Object.entries(checks)) {
      await test.step(kind, async () => {
        try {
          await expectCase(idOf(kind), () => check(app));
        } catch (error) {
          failures.push(`${idOf(kind)}: ${error}`);
        }
      });
    }
    expect(failures.join('\n\n')).toBe('');
  };
  return [
    name,
    { annotation: covers(...Object.keys(checks).map(idOf)) },
    // Playwright reads from the parameter which app to start
    own
      ? ({ app }): Promise<void> => checkAll(app)
      : ({ sharedApp }): Promise<void> => checkAll(sharedApp),
  ];
}

/** What the app keeps in files of its own, by path. */
function filesOf({ userData }: App): Record<string, string> {
  const files: Record<string, string> = {};
  for (const name of [
    'credentials.json',
    'preferences.json',
    'models',
    'saved_audios',
  ]) {
    const start = path.join(userData, name);
    if (!fs.existsSync(start)) continue;
    const inside = fs.statSync(start).isDirectory()
      ? fs.readdirSync(start, { recursive: true }).map(String)
      : [''];
    for (const file of inside.map((entry) => path.join(start, entry))) {
      if (fs.statSync(file).isFile()) {
        files[path.relative(userData, file)] = createHash('sha256')
          .update(fs.readFileSync(file))
          .digest('hex');
      }
    }
  }
  return files;
}

/** Sends a request, and gives up once the app has answered later ones. */
async function trySend(
  app: App,
  name: string,
  params?: unknown,
): Promise<{ answered: boolean; reply: unknown }> {
  const late = async (): Promise<{ answered: boolean; reply: unknown }> => {
    await new Promise((resolve) => setTimeout(resolve, 100));
    for (let n = 0; n < 5; n += 1) {
      await app.request('trigger:get:one', byQuery(NOTHING));
    }
    return { answered: false, reply: null };
  };
  return Promise.race([app.send<unknown>(name, params), late()]);
}

/**
 * A request with which the app cannot do anything: it answers, no more. Some
 * channels also promise to say why.
 */
export const refuses =
  (name: string, params?: unknown, reason?: string | RegExp): Check =>
  async (app) => {
    const before = await app.database.everything();
    const filesBefore = filesOf(app);
    const { answered, reply } = await trySend(app, name, params);
    const problems = await app.takeErrors();
    const after = await app.database.everything();
    const text = JSON.stringify(reply) ?? '';
    expect({
      answered,
      problems: problems.map((problem) => problem.split('\n')[0]),
      changed: Object.keys(after).filter(
        (table) => !isDeepStrictEqual(after[table], before[table]),
      ),
      // entries that nobody has asked for
      shown: Object.keys(before).filter((table) =>
        before[table].some(({ id }) => id && text.includes(String(id))),
      ),
    }).toEqual({ answered: true, problems: [], changed: [], shown: [] });
    expect(filesOf(app)).toEqual(filesBefore);
    if (reason) {
      expect(reply).toMatchObject({ ok: false });
      expect((reply as { error: string }).error).toMatch(reason);
    }
  };

/** Stands for the time at which the app got a request. */
export const NOW = Symbol('now');

export const timeOf = (value: Row[string]): number =>
  Date.parse(`${String(value).replace(' ', 'T')}Z`);

/** Checks that something happened after `from`, a time of the tests' clock. */
export function expectSince(value: Row[string], from: number): void {
  expect(timeOf(value)).toBeGreaterThanOrEqual(from - CLOCKS_MS);
  expect(timeOf(value)).toBeLessThanOrEqual(Date.now() + CLOCKS_MS);
}

/** A request that changes these values of these entries, and nothing else. */
export async function expectChange(
  app: App,
  name: string,
  params: unknown,
  changes: Record<string, Record<string, Record<string, Row[string] | symbol>>>,
): Promise<unknown> {
  const expected = await app.database.everything();
  const from = Date.now();
  const { answered, reply } = await app.send(name, params);
  expect(answered, 'an answer').toBe(true);
  const after = await app.database.everything();
  for (const [table, entries] of Object.entries(changes)) {
    for (const [id, values] of Object.entries(entries)) {
      const old = expected[table].find((row) => row.id === id) as Row;
      const now = after[table].find((row) => row.id === id) as Row;
      for (const [key, value] of Object.entries(values)) {
        if (typeof value === 'symbol') {
          expectSince(now[key], from);
          old[key] = now[key];
        } else {
          old[key] = value;
        }
      }
      if ('updatedAt' in old) old.updatedAt = now.updatedAt;
    }
  }
  expect(after).toEqual(expected);
  return reply;
}

/** A row as the app hands it out. */
export const handedOut = (row: Row): Values =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      if (typeof value !== 'string') return [key, value];
      if (/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/.test(value)) {
        return [key, new Date(`${value.replace(' ', 'T')}Z`).toISOString()];
      }
      return [key, value.startsWith('{') ? JSON.parse(value) : value];
    }),
  );

export const rowOf = async (
  app: App,
  table: string,
  id: string,
): Promise<Row> =>
  (await app.database.all(`SELECT * FROM "${table}" WHERE id = ?`, id))[0];

/** An entry in an answer has to say what is stored about it. */
export function expectAsStored(answer: Values, row: Row): void {
  const entry: Values = JSON.parse(JSON.stringify(answer));
  for (const [key, value] of Object.entries(handedOut(row))) {
    const owner = key.replace(/Id$/, '');
    if (key === 'type') continue;
    if (key === owner) {
      const given = entry[key] ?? null;
      expect(typeof given === 'boolean' ? Number(given) : given, key).toEqual(
        value,
      );
    } else if (owner in entry) {
      const other = entry[owner] as { id: string } | null;
      expect(other ? other.id : null, key).toBe(value);
    }
  }
}

/** An Interaction of a participant, with its two Exchanges. */
export async function running(
  app: App,
  email = RESEARCHER,
): Promise<{ interaction: string; exchanges: string[]; participant: string }> {
  const assistant = await make.assistant(app, 'Interviewer', { email });
  const participant = await make.participant(app, 'Robin', { email });
  const experiment = await make.experiment(app, 'Garden', {
    email,
    participants: [participant],
    interactionTemplates: [
      await make.interactionTemplate(app, 'Visit', {
        email,
        exchangeTemplates: [
          await make.exchangeTemplate(app, 'Flowers', { email, assistant }),
          await make.exchangeTemplate(app, 'Trees', { email, assistant }),
        ],
      }),
    ],
  });
  const [{ id }] = await app.database.all<{ id: string }>(
    'SELECT id FROM interaction WHERE experimentId = ?',
    experiment,
  );
  const exchanges = await app.database.all<{ id: string }>(
    'SELECT id FROM exchange WHERE interactionId = ? ORDER BY "order"',
    id,
  );
  return {
    interaction: id,
    exchanges: exchanges.map((exchange) => exchange.id),
    participant,
  };
}
