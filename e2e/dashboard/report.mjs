// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { explainGaps, mergeCoverage } from '../coverage/merge.mjs';
import { mutationResults } from '../mutation/results.mjs';
import { page } from './page.mjs';

/**
 * Reads the result files of a run, decides what is wrong, and writes the
 * dashboard. The files can come from several computers: each part of a run in
 * CI leaves its own folder, and all of them are read together.
 */
const e2e = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const data = (...names) => readJson(path.join(e2e, ...names));
/** The known bugs, each from a file of its own. */
const knownBugs = () => {
  const folder = path.join(e2e, 'matrix', 'bugs');
  // Git keeps no empty folder
  const names = fs.existsSync(folder) ? fs.readdirSync(folder) : [];
  return names
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => data('matrix', 'bugs', name));
};

/** Every file with this name in the results, with the folder that holds it. */
const findAll = (results, name) =>
  fs
    .readdirSync(results, { recursive: true })
    .map(String)
    .filter((file) => path.basename(file) === name)
    .map((file) => path.dirname(path.join(results, file)));

const PLATFORMS = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' };

const annotationsOf = (test, type) =>
  test.annotations
    .filter((annotation) => annotation.type === type)
    .map(({ description }) => description);

/**
 * What a test's outcome means. A test of a known bug is expected to fail; if
 * it passes, the bug is gone and the mark has to go as well.
 */
function outcome(test) {
  const marked = annotationsOf(test, 'known-bug').length > 0;
  switch (test.status) {
    case 'skipped':
      return 'skipped';
    case 'flaky':
      return 'flaky';
    case 'expected':
      return marked ? 'known bug' : 'passed';
    default:
      return 'failed';
  }
}

/** Playwright's report as one flat list of tests. */
function endToEndTests(folder, platform) {
  const tests = [];
  const visit = (suite, titles) => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        // the last try decides, but the first failure explains
        const failure =
          test.results.find(({ status }) => status !== 'passed') ??
          test.results[0];
        const state = outcome(test);
        const shown = !['passed', 'skipped'].includes(state);
        const attachment = (name) => {
          const found = failure?.attachments.find(
            (candidate) => candidate.name === name,
          );
          // empty if the app wrote nothing
          return found ? Buffer.from(found.body, 'base64') : null;
        };
        tests.push({
          name: [...titles, spec.title].filter(Boolean).join(' › '),
          file: `e2e/tests/${spec.file}`,
          line: spec.line,
          platform,
          state,
          seconds:
            test.results.reduce((sum, { duration }) => sum + duration, 0) /
            1000,
          covers: annotationsOf(test, 'covers'),
          bugs: annotationsOf(test, 'known-bug'),
          personas: annotationsOf(test, 'persona'),
          scenario: annotationsOf(test, 'scenario')[0] ?? null,
          reason: annotationsOf(test, 'skip')[0] ?? null,
          error: shown
            ? (failure?.errors ?? []).map(({ message }) => message).join('\n\n')
            : null,
          screenshot: shown
            ? attachment('screenshot')?.toString('base64') ?? null
            : null,
          log: shown ? attachment('app log')?.toString('utf8') ?? null : null,
        });
      }
    }
    for (const child of suite.suites ?? []) {
      visit(
        child,
        child.file === child.title ? titles : [...titles, child.title],
      );
    }
  };
  const report = readJson(path.join(folder, 'tests.json'));
  for (const suite of report.suites) visit(suite, []);
  // errors outside of any test, such as a file that does not load
  const broken = report.errors.map(({ message }) => message);
  return { tests, broken };
}

/** Vitest's report as one flat list of tests. */
const unitTests = (folder, platform) =>
  readJson(path.join(folder, 'unit.json')).testResults.flatMap(
    ({ name, assertionResults, message }) => {
      const file = name
        .slice(name.search(/(src|scripts)[\\/]/))
        .replaceAll('\\', '/');
      if (!assertionResults.length && message) {
        return [
          { name: file, file, platform, state: 'failed', error: message },
        ];
      }
      return assertionResults.map(({ fullName, status, failureMessages }) => ({
        name: fullName.trim(),
        file,
        platform,
        state: status === 'passed' || status === 'failed' ? status : 'skipped',
        error: failureMessages?.join('\n') || null,
      }));
    },
  );

// the worst outcome of the tests of a case is the case's own
const ORDER = ['failed', 'flaky', 'known bug', 'skipped', 'passed'];
const worst = (states) =>
  ORDER.find((state) => states.includes(state)) ?? 'not tested';

/**
 * The matrix, with the tests of each case and what came out of them. A few
 * cases exist on one system only: elsewhere they do not count.
 */
function matrixResults(matrix, tests, units, bugs, platforms) {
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
            only && !platforms.includes(only)
              ? 'elsewhere'
              : worst(covering.map((test) => stateFor(id, test))),
          tests: [...new Set(covering.map(({ name }) => name))],
        };
      }),
    })),
  }));
}

const share = ({ total, covered }) => (total ? (100 * covered) / total : 100);
/** Never rounds up to 100: a gap must stay visible. */
export const percent = (value) =>
  value === 100 ? '100%' : `${(Math.floor(value * 10) / 10).toFixed(1)}%`;

export function report(results, computers = 1) {
  const parts = findAll(results, 'run.json').map((folder) => ({
    folder,
    ...readJson(path.join(folder, 'run.json')),
  }));
  const [first] = parts;
  const platformOf = ({ platform }) => PLATFORMS[platform] ?? platform;
  const platforms = [...new Set(parts.map(platformOf))];

  const problems = [];
  if (parts.length < computers) {
    problems.push(`Only ${parts.length} of ${computers} parts left results.`);
  }
  const tests = [];
  const units = [];
  for (const part of parts) {
    if (fs.existsSync(path.join(part.folder, 'tests.json'))) {
      const { tests: found, broken } = endToEndTests(
        part.folder,
        platformOf(part),
      );
      tests.push(...found);
      problems.push(
        ...broken.map((message) => `A test file did not load: ${message}`),
      );
    }
    if (fs.existsSync(path.join(part.folder, 'unit.json'))) {
      units.push(...unitTests(part.folder, platformOf(part)));
    }
  }
  // mutation tests take long, and run by themselves
  const [mutated] = findAll(results, 'mutation.json');
  if (!tests.length && !mutated) problems.push('No end-to-end test ran.');

  const count = (list, state) =>
    list.filter((test) => test.state === state).length;
  for (const { name, state, platform } of [...tests, ...units]) {
    const which = platforms.length > 1 ? `${name} (${platform})` : name;
    if (state === 'failed') problems.push(`Failed: ${which}`);
    if (state === 'flaky')
      problems.push(`Flaky, passed only when tried again: ${which}`);
  }

  // a part of the suite says nothing about what the rest covers
  const partial =
    !tests.length || !units.length || parts.some((part) => part.partial);

  const bugs = knownBugs();
  const matrix = matrixResults(
    data('matrix', 'matrix.json'),
    tests,
    units,
    bugs,
    platforms,
  );
  const cases = matrix
    .flatMap(({ rows }) => rows.flatMap((row) => row.cases))
    .filter(({ state }) => state !== 'elsewhere');
  const covered = cases.filter(({ state }) => state === 'passed').length;

  const coverage = mergeCoverage(results);
  const { missing, outdated } = explainGaps(
    coverage.files,
    data('coverage', 'gaps.json'),
    platforms,
  );
  if (!partial) {
    if (missing.length) {
      problems.push(
        `Code that never ran, without a reason: ${missing.length} places, such as ${missing[0]}`,
      );
    }
    for (const { file, code } of outdated) {
      problems.push(`Code that has a reason not to run does: ${file}: ${code}`);
    }
  }

  // without new ones, the last count
  const mutationFile = path.join(
    mutated ?? path.join(e2e, '.history'),
    'mutation.json',
  );
  const mutation = fs.existsSync(mutationFile)
    ? { ...mutationResults(mutationFile), current: Boolean(mutated) }
    : null;
  if (mutated) {
    const unexplained = mutation.files.flatMap(({ name, missed }) =>
      missed
        .filter(({ reason }) => !reason)
        .map(({ line }) => `${name}:${line}`),
    );
    if (unexplained.length) {
      problems.push(
        `Faults that no test noticed, without a reason: ${unexplained.length}, such as ${unexplained[0]}`,
      );
    }
    for (const { file, code } of mutation.outdated) {
      problems.push(
        `The tests catch a fault that has a reason: ${file}: ${code}`,
      );
    }
  }

  const measures = {
    lines: share(coverage.total.lines),
    branches: share(coverage.total.branches),
    functions: share(coverage.total.functions),
    matrix: share({ total: cases.length, covered }),
    mutation: mutation?.score ?? null,
  };

  if (!partial) {
    const met = new Set(tests.flatMap((test) => test.bugs));
    for (const { id } of bugs) {
      if (!met.has(id)) problems.push(`No test met the known bug "${id}".`);
    }
  }
  for (const [measure, least] of Object.entries(data('minimum.json'))) {
    if (measure === 'mutation' ? !mutated : partial) continue;
    if (measures[measure] < least) {
      problems.push(
        `${measure}: ${percent(
          measures[measure],
        )} is below the minimum of ${least}%`,
      );
    }
  }

  const entry = {
    startedAt: first?.startedAt,
    commit: first?.commit,
    platforms,
    measures,
    passed: count(tests, 'passed') + count(units, 'passed'),
    failed: count(tests, 'failed') + count(units, 'failed'),
    flaky: count(tests, 'flaky'),
    knownBugs: count(tests, 'known bug'),
    skipped: count(tests, 'skipped') + count(units, 'skipped'),
    // the systems run at the same time
    seconds: Math.max(0, ...parts.map(({ seconds = 0 }) => seconds)),
  };
  const historyFile = path.join(e2e, '.history', 'runs.json');
  const history = fs.existsSync(historyFile) ? readJson(historyFile) : [];
  if (!partial && !history.some((run) => run.startedAt === entry.startedAt)) {
    history.push(entry);
    fs.mkdirSync(path.dirname(historyFile), { recursive: true });
    fs.writeFileSync(historyFile, JSON.stringify(history.slice(-100), null, 1));
  }

  const summary = {
    run: {
      startedAt: first?.startedAt,
      commit: first?.commit,
      branch: first?.branch,
      changed: parts.some(({ changed }) => changed),
      asleep: Math.max(0, ...parts.map(({ asleep = 0 }) => asleep)),
      platforms: [
        ...new Set(parts.map((part) => `${platformOf(part)} (${part.arch})`)),
      ],
      partial,
    },
    problems,
    entry,
    history,
    tests,
    units,
    matrix,
    coverage,
    mutation,
    personas: data('personas', 'personas.json'),
    scenarios: data('personas', 'scenarios.json'),
    bugs,
    limits: data('matrix', 'limits.json'),
  };
  fs.writeFileSync(
    path.join(results, 'summary.json'),
    JSON.stringify({ run: summary.run, problems, entry }, null, 2),
  );
  const dashboard = path.join(results, 'dashboard.html');
  fs.writeFileSync(dashboard, page(summary));
  return { problems, dashboard };
}
