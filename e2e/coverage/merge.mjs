// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import istanbul from 'istanbul-lib-coverage';
import fs from 'node:fs';
import path from 'node:path';

import { emptyCoverage } from './instrument.mjs';

const { createCoverageMap } = istanbul;

/** Adds the counts of one run of the app, or of one file of unit tests. */
function add(total, counts, name) {
  for (const [file, { s, f, b }] of Object.entries(counts)) {
    const known = total[file];
    if (
      !known ||
      Object.keys(s).length !== Object.keys(known.s).length ||
      Object.keys(b).length !== Object.keys(known.b).length
    ) {
      throw new Error(
        `${name} counted another version of ${file}: build the app again`,
      );
    }
    for (const id of Object.keys(s)) known.s[id] += s[id];
    for (const id of Object.keys(f)) known.f[id] += f[id];
    for (const id of Object.keys(b)) {
      b[id].forEach((count, index) => {
        known.b[id][index] += count;
      });
    }
  }
}

/** What never ran in a file, by line: the code itself, for the dashboard. */
function gaps(file, coverage) {
  const source = fs.readFileSync(file, 'utf8').split('\n');
  const found = [];
  const note = (kind, { start }) => {
    if (start?.line) {
      const code = source[start.line - 1].trim();
      found.push({ kind, line: start.line, code });
    }
  };
  for (const [id, count] of Object.entries(coverage.f)) {
    if (!count) note('function', coverage.fnMap[id].decl);
  }
  for (const [id, counts] of Object.entries(coverage.b)) {
    const { locations, loc } = coverage.branchMap[id];
    counts.forEach((count, index) => {
      // an `else` that is not written has no place of its own
      const place = locations[index]?.start?.line ? locations[index] : loc;
      if (!count) note('branch', place);
    });
  }
  for (const [id, count] of Object.entries(coverage.s)) {
    if (!count) note('statement', coverage.statementMap[id]);
  }
  return found.sort((a, b) => a.line - b.line);
}

/** Lines, branches and functions: how many there are, and how many ran. */
const numbers = (summary) =>
  Object.fromEntries(
    ['lines', 'branches', 'functions', 'statements'].map((kind) => {
      const { total, covered } = summary[kind];
      return [kind, { total, covered }];
    }),
  );

const totalOf = (coverage) => {
  const map = createCoverageMap(coverage);
  return { map, total: numbers(map.getCoverageSummary().toJSON()) };
};

/**
 * Adds up every count in the `coverage` folders of a run's results.
 * `end-to-end` and `unit` say how much each kind of test reaches by itself.
 */
export function mergeCoverage(results) {
  const all = { 'end-to-end': emptyCoverage(), unit: emptyCoverage() };
  const names = fs
    .readdirSync(results, { recursive: true })
    .map(String)
    .filter((name) => path.basename(path.dirname(name)) === 'coverage');
  for (const name of names) {
    const counts = JSON.parse(
      fs.readFileSync(path.join(results, name), 'utf8'),
    );
    const kind = path.basename(name).startsWith('unit-')
      ? 'unit'
      : 'end-to-end';
    add(all[kind], counts, name);
  }
  const alone = {
    'end-to-end': totalOf(all['end-to-end']).total,
    unit: totalOf(all.unit).total,
  };
  add(all['end-to-end'], all.unit, 'the unit tests');
  const { map, total } = totalOf(all['end-to-end']);
  return {
    total,
    alone,
    files: map.files().map((name) => {
      const file = map.fileCoverageFor(name);
      return {
        name,
        ...numbers(file.toSummary().toJSON()),
        gaps: gaps(name, file.toJSON()),
      };
    }),
  };
}

/**
 * Adds to each gap the reason from `gaps.json` why no test gets there. Each
 * reason names the places it is for. One that names systems is about code that
 * runs `on` these alone: where one of them took part, it explains nothing.
 * Returns where a reason is missing, and the reasons for code that does run.
 */
export function explainGaps(files, reasons, platforms) {
  const valid = reasons
    .filter(({ on = [] }) => !on.some((system) => platforms.includes(system)))
    .flatMap(({ places, ...why }) =>
      places.map((place) => ({ ...place, ...why })),
    );
  const used = new Set();
  const missing = [];
  for (const { name, gaps: found } of files) {
    for (const gap of found) {
      const known = valid.find(
        ({ file, kind, code }) =>
          file === name && kind === gap.kind && code === gap.code,
      );
      gap.reason = known
        ? [known.on && `Only on ${known.on.join(' and ')}.`, known.reason]
            .filter(Boolean)
            .join(' ')
        : null;
      if (known) used.add(known);
      else missing.push(`${name}:${gap.line}`);
    }
  }
  return { missing, outdated: valid.filter((reason) => !used.has(reason)) };
}
