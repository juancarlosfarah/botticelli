// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

// The worst outcome of the tests of a case is the case's own. Where some of the
// systems skip them, the others decide.
const ORDER = ['failed', 'flaky', 'known bug', 'passed', 'skipped'];
const worst = (states) =>
  ORDER.find((state) => states.includes(state)) ?? 'not tested';

/**
 * The matrix, with the tests of each case and what came out of them. A few
 * cases exist `only` on some systems: elsewhere they do not count.
 */
export function matrixResults(matrix, tests, units, bugs, platforms) {
  // everything else that a test with a known bug checks did hold
  const stateFor = (id, test) =>
    test.state === 'known bug' &&
    !bugs.some((bug) => test.bugs.includes(bug.id) && bug.cases.includes(id))
      ? 'passed'
      : test.state;
  return matrix.areas.map((area) => ({
    ...area,
    rows: area.rows.map((row) => ({
      ...row,
      cases: Object.entries(row.cases).map(([kind, expected]) => {
        const id = `${area.id}/${row.id}/${kind}`;
        const covering = [
          ...tests.filter(({ covers }) => covers.includes(id)),
          ...units.filter(({ file, name }) =>
            (row.unitTests?.[kind] ?? []).includes(`${file} › ${name}`),
          ),
        ];
        const only = row.only?.[kind] ?? null;
        return {
          id,
          kind,
          expected,
          only,
          state:
            only && !only.some((system) => platforms.includes(system))
              ? 'elsewhere'
              : worst(covering.map((test) => stateFor(id, test))),
          tests: [...new Set(covering.map(({ name }) => name))],
        };
      }),
    })),
  }));
}
