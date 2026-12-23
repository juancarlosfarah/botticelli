// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test } from '@playwright/test';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

import { makeTestFolder } from '../app/app';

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
  const screenshot = path.join(folder, 'screenshot.png');
  fs.writeFileSync(screenshot, 'a picture');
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
                { name: 'screenshot', path: screenshot },
              ],
            },
            { status: 'failed', error: 'the second try' },
          ),
          made('one that never ends', 'unexpected', [], {
            status: 'timedOut',
            error: 'it took too long',
            attachments: [
              { name: 'app log', body: '' },
              // on another computer
              { name: 'screenshot', path: '/nowhere/screenshot-2.png' },
            ],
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

  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      `import { report } from ${JSON.stringify(
        REPORT,
      )}; report(process.argv[1]);`,
      results,
    ],
    { cwd: path.join(__dirname, '..', '..') },
  );

  const { problems, entry } = JSON.parse(
    fs.readFileSync(path.join(results, 'summary.json'), 'utf8'),
  );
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

  const page = fs.readFileSync(path.join(results, 'dashboard.html'), 'utf8');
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
  // needs nothing from anywhere else
  expect(page).not.toMatch(/<(script|link|img)[^>]+(src|href)="(?!data:)/);
});
