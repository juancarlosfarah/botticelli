// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test } from '@playwright/test';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

import { makeTestFolder } from '../app/app';
import { explainGaps } from '../coverage/merge.mjs';
import { matrixResults } from '../matrix/results.mjs';

/**
 * The dashboard is made from the results of a run that never took place, with
 * one test of each outcome. It needs no app.
 */
const REPORT = pathToFileURL(
  path.join(__dirname, '..', 'dashboard', 'report.mjs'),
).href;

type Try = {
  status: 'passed' | 'failed' | 'timedOut' | 'skipped';
  error?: string;
  attachments?: Record<string, string>[];
};

type Gap = {
  kind: string;
  line: number;
  code: string;
  reason?: string | null;
};
type Reason = {
  reason: string;
  on?: string[];
  places: { file: string; kind: string; code: string }[];
};

/** One test as Playwright's report has it. */
const made = (
  title: string,
  status: 'expected' | 'unexpected' | 'flaky' | 'skipped',
  annotations: { type: string; description: string }[],
  ...tries: Try[]
): unknown => ({
  title,
  file: 'made-up.spec.ts',
  line: 7,
  tests: [
    {
      status,
      annotations,
      results: tries.map(({ error, attachments = [], ...rest }) => ({
        ...rest,
        duration: 1_000,
        errors: error ? [{ message: error }] : [],
        attachments,
      })),
    },
  ],
});

const base64 = (text: string): string => Buffer.from(text).toString('base64');

/** What `run.mjs` makes of these results. */
function reportOf(
  results: string,
  computers = 1,
): {
  problems: string[];
  entry: Record<string, unknown>;
  brief: string;
  page: string;
} {
  const program = `
    import { report } from ${JSON.stringify(REPORT)};
    report(process.argv[1], Number(process.argv[2]));
  `;
  execFileSync(
    process.execPath,
    ['--input-type=module', '--eval', program, results, String(computers)],
    { cwd: path.join(__dirname, '..', '..') },
  );
  const read = (name: string): string =>
    fs.readFileSync(path.join(results, name), 'utf8');
  const { problems, entry } = JSON.parse(read('summary.json'));
  return {
    problems,
    entry,
    brief: read('summary.md'),
    page: read('dashboard.html'),
  };
}

test('the dashboard shows every kind of result', () => {
  // not among the results of this run, whose report would count them as well
  const folder = makeTestFolder();
  const results = path.join(folder, 'results');
  fs.mkdirSync(path.join(results, 'coverage'), { recursive: true });
  const write = (name: string, content: unknown): void =>
    fs.writeFileSync(path.join(results, name), JSON.stringify(content));
  write('run.json', {
    startedAt: '2026-12-24T09:00:00.000Z',
    commit: '0123456789abcdef',
    branch: 'made/up',
    platform: 'linux',
    arch: 'x64',
    // keeps it out of the list of earlier runs
    partial: true,
    asleep: 132,
  });
  write('tests.json', {
    errors: [{ message: 'broken.spec.ts has a typing error' }],
    suites: [
      {
        title: 'made-up.spec.ts',
        file: 'made-up.spec.ts',
        specs: [
          made('one that passes', 'expected', [], { status: 'passed' }),
          made(
            'one that fails',
            'unexpected',
            [],
            {
              status: 'failed',
              error: 'expected <b>this</b>',
              attachments: [
                { name: 'app log', body: base64('the log of the first try') },
                { name: 'screenshot', body: base64('a picture') },
              ],
            },
            { status: 'failed', error: 'the second try' },
          ),
          made('one that never ends', 'unexpected', [], {
            status: 'timedOut',
            error: 'it took too long',
            attachments: [{ name: 'app log', body: '' }],
          }),
          made(
            'one that needs a second try',
            'flaky',
            [],
            { status: 'failed', error: 'only the first time' },
            { status: 'passed' },
          ),
          made(
            'one that is skipped',
            'skipped',
            [{ type: 'skip', description: 'because of the weather' }],
            { status: 'skipped' },
          ),
        ],
      },
    ],
  });

  const { problems, entry, brief, page } = reportOf(results);
  expect(problems).toEqual([
    'A test file did not load: broken.spec.ts has a typing error',
    'Failed: one that fails',
    'Failed: one that never ends',
    'Flaky, passed only when tried again: one that needs a second try',
  ]);
  expect(entry).toMatchObject({
    platforms: ['Linux'],
    passed: 1,
    failed: 2,
    flaky: 1,
    skipped: 1,
  });

  for (const shown of [
    '4 problems',
    'The computer slept for 2 min 12 s during this run.',
    'expected &#60;b&#62;this&#60;/b&#62;',
    'the log of the first try',
    `data:image/png;base64,${base64('a picture')}`,
    'it took too long',
    'only the first time',
    'because of the weather',
  ]) {
    expect(page).toContain(shown);
  }
  // the short version, for the page of a run in CI
  expect(brief).toMatch(
    /^### ✕ 4 problems\n[^]*\n1 passed, 2 failed, 1 flaky, 1 skipped, in /,
  );
  for (const problem of problems) expect(brief).toContain(`\n- ${problem}\n`);

  // needs nothing from anywhere else
  expect(page).not.toMatch(/<(script|link|img)[^>]+(src|href)="(?!data:)/);
});

test('the results of several computers make one dashboard', () => {
  const results = makeTestFolder();
  const flaky = made(
    'one that needs a second try',
    'flaky',
    [],
    { status: 'failed', error: 'only the first time' },
    { status: 'passed' },
  );
  const passed = made('one that passes', 'expected', [], { status: 'passed' });
  const parts = [
    { platform: 'linux', seconds: 200, specs: [passed] },
    { platform: 'win32', seconds: 300, specs: [flaky] },
  ];
  for (const [n, { platform, seconds, specs }] of parts.entries()) {
    const folder = path.join(results, `computer-${n}`);
    fs.mkdirSync(folder);
    const write = (name: string, content: unknown): void =>
      fs.writeFileSync(path.join(folder, name), JSON.stringify(content));
    write('run.json', {
      startedAt: '2026-12-24T09:00:00.000Z',
      commit: '0123456789abcdef',
      platform,
      arch: 'x64',
      seconds,
      partial: true,
    });
    write('tests.json', {
      errors: [],
      suites: [{ title: 'made-up.spec.ts', file: 'made-up.spec.ts', specs }],
    });
  }

  const { problems, entry, page } = reportOf(results, 3);
  expect(problems).toEqual([
    'Only 2 of 3 parts left results.',
    'Flaky, passed only when tried again: one that needs a second try (Windows)',
  ]);
  expect(entry).toMatchObject({
    platforms: ['Linux', 'Windows'],
    passed: 1,
    flaky: 1,
    // they work at the same time
    seconds: 300,
  });
  // which of the systems
  expect(page).toContain('one that needs a second try (Windows)</span');
  const [, header] = page.split(/<\/?header>/);
  expect(header).toContain('Linux (x64), Windows (x64) · took 5 min');
});

test('a case of the matrix counts if its test passed on some system', () => {
  const row = {
    id: 'row',
    cases: { passed: '', skipped: '', failed: '', mac: '', open: '' },
    only: { mac: ['macOS'] },
  };
  const ran = (kind: string, ...states: string[]): object[] =>
    states.map((state) => ({
      name: kind,
      covers: [`area/row/${kind}`],
      state,
    }));
  const tests = [
    ...ran('passed', 'passed', 'skipped'),
    ...ran('skipped', 'skipped', 'skipped'),
    ...ran('failed', 'passed', 'failed'),
    ...ran('mac', 'skipped', 'skipped'),
  ];
  const matrix = { areas: [{ id: 'area', rows: [row] }] };
  const [area] = matrixResults(matrix, tests, [], [], ['Windows', 'Linux']);
  expect(area.rows[0].cases).toMatchObject([
    { kind: 'passed', state: 'passed' },
    { kind: 'skipped', state: 'skipped' },
    { kind: 'failed', state: 'failed' },
    { kind: 'mac', state: 'elsewhere' },
    { kind: 'open', state: 'not tested' },
  ]);
});

test('code that never ran needs a reason', () => {
  const gap = (line: number, code: string): Gap => ({
    kind: 'branch',
    line,
    code,
  });
  const files = [
    { name: 'src/a.ts', gaps: [gap(3, 'if (isLinux) {'), gap(9, 'late();')] },
    { name: 'src/b.ts', gaps: [gap(4, 'late();')] },
  ];
  const reason = 'Nobody can wait that long.';
  const because = (on: string[] | undefined, ...codes: string[]): Reason => ({
    reason,
    on,
    places: codes.map((code) => ({ file: 'src/a.ts', kind: 'branch', code })),
  });
  const reasons = [
    because(undefined, 'late();', 'sooner();'),
    because(['Linux'], 'if (isLinux) {'),
    because(['macOS'], 'if (isMac) {'),
  ];
  const outdated = [expect.objectContaining({ code: 'sooner();' })];

  // the code for the Mac did run, so that nothing is said about it
  expect(explainGaps(files, reasons, ['macOS'])).toEqual({
    missing: ['src/b.ts:4'],
    outdated,
  });
  expect(files[0].gaps).toMatchObject([
    { reason: 'Only on Linux. Nobody can wait that long.' },
    { reason: 'Nobody can wait that long.' },
  ]);
  expect(files[1].gaps).toMatchObject([{ reason: null }]);

  // on Linux, the code for Linux has to run
  expect(explainGaps(files, reasons, ['macOS', 'Linux'])).toEqual({
    missing: ['src/a.ts:3', 'src/b.ts:4'],
    outdated,
  });
});

test('the faults that the tests missed are listed, with their reasons', () => {
  const results = makeTestFolder();
  const write = (name: string, content: unknown): void =>
    fs.writeFileSync(path.join(results, name), JSON.stringify(content));
  // they run by themselves, without any other test
  write('run.json', {
    startedAt: '2026-12-24T09:00:00.000Z',
    commit: '0123456789abcdef',
    platform: 'linux',
    arch: 'x64',
  });
  const source = 'export const isLate = (a, b) =>\n  a > b;\n';
  /** A fault in the comparison, which is the second line. */
  const fault = (status: string, replacement: string): unknown => ({
    status,
    replacement,
    statusReason: 'only changes what the log says',
    location: { start: { line: 2, column: 3 }, end: { line: 2, column: 8 } },
  });
  write('mutation.json', {
    files: {
      'src/made-up.ts': {
        source,
        mutants: [
          fault('Killed', 'a < b'),
          fault('Timeout', 'true'),
          fault('Survived', 'a >= b'),
          fault('NoCoverage', 'false'),
          fault('Ignored', 'a - b'),
          // says nothing: it is no program at all
          fault('CompileError', 'a >> b'),
        ],
      },
    },
  });

  const { problems, entry, page } = reportOf(results);
  expect(problems).toEqual([
    'Faults that no test noticed, without a reason: 2, such as src/made-up.ts:2',
    expect.stringMatching(/^mutation: 50\.0% is below the minimum of \d+%$/),
  ]);
  expect(entry).toMatchObject({ measures: { mutation: 50 } });
  for (const shown of [
    '2 of 4 faults put into the core logic',
    '1 fault not counted: only changes what the log says.',
    '<code>a &#62; b</code>',
    '<code>a &#62;= b</code>',
    '<code>false</code>',
  ]) {
    expect(page).toContain(shown);
  }
  expect(page).not.toContain('a - b');
  expect(page).not.toContain('a &#62;&#62; b');
});
