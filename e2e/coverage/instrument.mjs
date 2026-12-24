// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { createInstrumenter } from 'istanbul-lib-instrument';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Counts what runs. The TypeScript of `src/` is instrumented as it was
 * written, before any other build step, by the same code for the unit tests
 * and for the app that the end-to-end tests drive. Both therefore count the
 * same lines, branches and functions, and their counts can be added up.
 *
 * Every command runs from the repository's root folder. Files are named
 * relative to it, so that counts from different computers can be merged.
 */
const root = process.cwd();

const options = (parserPlugins) => ({
  esModules: true,
  compact: false,
  coverageVariable: '__coverage__',
  // no `new Function`, which the interface's content security policy forbids
  coverageGlobalScope: 'globalThis',
  coverageGlobalScopeFunc: false,
  parserPlugins: ['typescript', 'decorators-legacy', ...parserPlugins],
});

const instrumenters = {
  '.ts': createInstrumenter(options([])),
  '.tsx': createInstrumenter(options(['jsx'])),
};

/** Files in `src/` that only the unit tests use. */
const HELPERS = ['src/main/llm/testing.ts'];

/** The name of a file in the report, or null if it is not measured. */
export function measuredName(file) {
  const name = path.relative(root, file).split(path.sep).join('/');
  const measured =
    name.startsWith('src/') &&
    /\.tsx?$/.test(name) &&
    !/\.test\.tsx?$|\.d\.ts$/.test(name) &&
    !HELPERS.includes(name);
  return measured ? name : null;
}

function instrument(code, name) {
  const instrumenter = instrumenters[path.extname(name)];
  return {
    code: instrumenter.instrumentSync(code, name),
    counters: instrumenter.lastFileCoverage(),
  };
}

const countersOfAll = () =>
  Object.fromEntries(
    fs
      .readdirSync(path.join(root, 'src'), { recursive: true })
      .map((file) => measuredName(path.join(root, 'src', file)))
      .filter(Boolean)
      .sort()
      .map((name) => [
        name,
        instrument(fs.readFileSync(path.join(root, name), 'utf8'), name)
          .counters,
      ]),
  );
let counters;

/** Every measured file with all its counters at zero, loaded by a test or not. */
export function emptyCoverage() {
  counters ??= countersOfAll();
  return structuredClone(counters);
}

/**
 * The Vite plugin. It must come first, to see the source as it was written.
 *
 * @returns {import('vite').Plugin}
 */
export function instrumentCoverage() {
  return {
    name: 'botticelli-e2e-coverage',
    enforce: 'pre',
    transform(code, id) {
      const name = measuredName(id.split('?')[0]);
      return name ? { code: instrument(code, name).code, map: null } : null;
    },
  };
}
