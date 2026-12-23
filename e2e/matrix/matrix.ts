// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { test } from '@playwright/test';

import type { Persona } from '../personas/personas';
import scenarios from '../personas/scenarios.json';
import bugs from './bugs.json';
import matrix from './matrix.json';

/** How a test says what it checks, for the dashboard. */
type Annotation = { type: string; description: string };

const cases = new Set(
  matrix.areas.flatMap((area) =>
    area.rows.flatMap((row) =>
      Object.keys(row.cases).map((kind) => `${area.id}/${row.id}/${kind}`),
    ),
  ),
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
 * `bugs.json` with the cases that it breaks. Only this expectation may fail,
 * everything around it has to hold. Once the bug is fixed the test fails,
 * until the mark is removed.
 */
export async function knownBug(
  id: string,
  expectation: () => unknown,
): Promise<void> {
  const { annotations } = test.info();
  const broken = (bugs as { id: string; cases: string[] }[])
    .filter((bug) => bug.id === id)
    .flatMap((bug) => bug.cases.map(knownCase));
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
  } catch {
    annotations.push({ type: 'known-bug', description: id });
    return;
  }
  throw new Error(`${id} is fixed: check this without knownBug from now on`);
}
