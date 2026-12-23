// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { test } from '@playwright/test';
import fs from 'fs';
import path from 'path';

import type { Persona } from '../personas/personas';
import scenarios from '../personas/scenarios.json';
import matrix from './matrix.json';

/**
 * A known bug, with the cases of the matrix that it breaks. Each has a file of
 * its own in `bugs/`, named after its id, which goes away with the bug: so two
 * fixes never change the same file.
 */
export type Bug = {
  id: string;
  title: string;
  cases: string[];
  effect: string;
  fix: string;
};

const bugsFolder = path.join(__dirname, 'bugs');
export const bugs: Bug[] = (
  fs.existsSync(bugsFolder) ? fs.readdirSync(bugsFolder) : []
).map((file) =>
  JSON.parse(fs.readFileSync(path.join(bugsFolder, file), 'utf8')),
);

const bugOf = (id: string): Bug => {
  const bug = bugs.find((candidate) => candidate.id === id);
  if (!bug) throw new Error(`there is no known bug "${id}"`);
  return bug;
};

/** How a test says what it checks, for the dashboard. */
type Annotation = { type: string; description: string };

const cases = new Set(
  matrix.areas.flatMap((area) =>
    area.rows.flatMap((row) =>
      Object.keys(row.cases).map((kind) => `${area.id}/${row.id}/${kind}`),
    ),
  ),
);

export const isCase = (id: string): boolean => cases.has(id);

/** The addresses of all screens, with names for the parts that differ. */
export const routes: string[] = matrix.areas.flatMap(({ rows }) =>
  (rows as { route?: string }[]).flatMap(({ route }) => route ?? []),
);

const known = (id: string, ids: Iterable<string>, what: string): string => {
  if (![...ids].includes(id)) throw new Error(`there is no ${what} "${id}"`);
  return id;
};

const knownCase = (id: string): string =>
  known(id, cases, 'case of the matrix');

/** The cases of the matrix whose outcome a test checks. */
export const covers = (...ids: string[]): Annotation[] =>
  ids.map((id) => ({ type: 'covers', description: knownCase(id) }));

/** Who takes part in a test's interviews, and in which scenario. */
export const interview = (
  scenario: string,
  ...personas: Persona[]
): Annotation[] => [
  {
    type: 'scenario',
    description: known(
      scenario,
      scenarios.map(({ id }) => id),
      'scenario',
    ),
  },
  ...personas.map(({ id }) => ({ type: 'persona', description: id })),
];

/**
 * An expectation that the app does not meet yet, because of a bug listed in
 * `bugs/` with the cases that it breaks. Only this expectation may fail,
 * everything around it has to hold. Once the bug is fixed the test fails,
 * until the mark is removed. If the expectation is a longer story, `failure`
 * says how it ends for now, so that no other failure hides behind the bug.
 */
export async function knownBug(
  id: string,
  expectation: () => unknown,
  failure?: RegExp,
): Promise<void> {
  const { annotations } = test.info();
  const broken = bugOf(id).cases.map(knownCase);
  if (
    !annotations.some(
      ({ type, description = '' }) =>
        type === 'covers' && broken.includes(description),
    )
  ) {
    throw new Error(`this test covers no case that a known bug "${id}" breaks`);
  }
  try {
    await expectation();
  } catch (error) {
    if (failure && !failure.test(String(error))) throw error;
    annotations.push({ type: 'known-bug', description: id });
    return;
  }
  throw new Error(`${id} is fixed: check this without knownBug from now on`);
}

/**
 * Checks one case of the matrix, for tests that go through many of them: if
 * the files in `bugs/` say that a bug breaks it, it has to fail.
 */
export async function expectCase(
  id: string,
  expectation: () => unknown,
): Promise<void> {
  const bug = bugs.find(({ cases: broken }) => broken.includes(id));
  if (bug) await knownBug(bug.id, expectation);
  else await expectation();
}
