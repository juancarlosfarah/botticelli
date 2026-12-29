// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test } from '@playwright/test';
import fs from 'fs';
import path from 'path';

import * as channels from '../../src/shared/channels';
import { ProviderKind } from '../../src/shared/llm/providers';
import { PromptLayer } from '../../src/shared/quiet/promptLayers';
import { TriggerKind } from '../../src/shared/quiet/triggers';
import { bugs, covers, isCase } from '../matrix/matrix';
import matrix from '../matrix/matrix.json';

/**
 * Compares the matrix with the source, so that nothing new is forgotten. As
 * soon as the app has a screen, a request, a table or a provider without a
 * row in the matrix, one of these tests fails. They need no app.
 */
const root = path.resolve(__dirname, '../..');
const read = (file: string): string =>
  fs.readFileSync(path.join(root, file), 'utf8');
/** What a pattern finds in a text. */
const found = (text: string, pattern: RegExp): string[] =>
  [...text.matchAll(pattern)].map(([, name]) => name);

type Row = { id: string; source: string; route?: string };
const rowsIn = (area: string): Row[] =>
  matrix.areas.find(({ id }) => id === area)?.rows ?? [];
const allRows: Row[] = matrix.areas.flatMap(({ rows }) => rows as Row[]);
const idsIn = (area: string): string[] => rowsIn(area).map(({ id }) => id);

/** The address of every screen. */
const screens = (): string[] =>
  found(read('src/renderer/src/main.tsx'), /\bpath: '([^']+)'/g).map((route) =>
    route.startsWith('/') ? route : `/${route}`,
  );

const ENTITIES = 'src/main/entity';

/** The files of what the database holds, but for what others are built on. */
const entities = (): string[] => {
  const [list] = found(
    read('src/main/data-source.ts'),
    /\bentities: \[([^\]]+)\]/g,
  );
  const foundations = fs
    .readdirSync(path.join(root, ENTITIES))
    .flatMap((file) =>
      found(read(`${ENTITIES}/${file}`), /\bclass \w+ extends (\w+)/g),
    );
  return found(list, /(\w+)/g)
    .filter((name) => !foundations.includes(name))
    .map((name) => `${ENTITIES}/${name}.ts`);
};

for (const [what, inTheApp, inTheMatrix] of [
  ['screen', screens(), allRows.map(({ route }) => route)],
  ['channel', Object.values(channels), idsIn('channels')],
  ['entity', entities(), rowsIn('entities').map(({ source }) => source)],
  ['provider', Object.values(ProviderKind), idsIn('providers')],
  ['condition of a Trigger', Object.values(TriggerKind), idsIn('triggers')],
  ['prompt layer', Object.values(PromptLayer), idsIn('prompts')],
] as const) {
  test(
    `every ${what} is in the matrix`,
    { annotation: covers('safety/matrix/complete') },
    () => {
      expect(inTheApp).not.toEqual([]);
      expect(inTheApp.filter((name) => !inTheMatrix.includes(name))).toEqual(
        [],
      );
    },
  );
}

test(
  'nothing in the matrix is there twice',
  { annotation: covers('safety/matrix/twice') },
  () => {
    const names = (value: object): string[] =>
      Object.entries(value).flatMap(([name, inner]) => [
        ...(Array.isArray(value) ? [] : [name]),
        ...(typeof inner === 'object' ? names(inner) : []),
      ]);
    // of two entries with the same name, only the second one is read
    const written = found(
      read('e2e/matrix/matrix.json'),
      /"((?:[^"\\]|\\.)+)":/g,
    );
    expect(written.sort()).toEqual(names(matrix).sort());
  },
);

test(
  'every row of the matrix names a file that exists',
  { annotation: covers('safety/matrix/sources') },
  () => {
    const missing = allRows.filter(
      ({ source }) => !fs.existsSync(path.join(root, source)),
    );
    expect(missing).toEqual([]);
  },
);

test(
  'every known bug breaks something that is in the matrix',
  { annotation: covers('safety/matrix/bugs') },
  () => {
    for (const { id, cases } of bugs) {
      expect(cases, id).not.toEqual([]);
      expect(
        cases.filter((name) => !isCase(name)),
        id,
      ).toEqual([]);
    }
  },
);
