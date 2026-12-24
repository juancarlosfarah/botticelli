// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(folder, '..', '..');

/** What came of a fault; one that does not even compile says nothing. */
const CAUGHT = ['Killed', 'Timeout'];
const MISSED = ['Survived', 'NoCoverage'];

const oneLine = (text) => text.replace(/\s+/g, ' ').trim();
const share = (part, whole) => (whole ? (100 * part) / whole : 100);

/** The text between two places of a file, both counted from 1. */
function textBetween(lines, { start, end }) {
  const chosen = lines.slice(start.line - 1, end.line);
  chosen[chosen.length - 1] = chosen.at(-1).slice(0, end.column - 1);
  chosen[0] = chosen[0].slice(start.column - 1);
  return chosen.join('\n');
}

/**
 * Sums up the report of Stryker for the dashboard: how many faults the unit
 * tests noticed, and those that they missed, with the reason if
 * `survivors.json` has one. There, each reason names the faults it is for.
 *
 * @param {string} file the report
 */
export function mutationResults(file) {
  const report = JSON.parse(fs.readFileSync(file, 'utf8'));
  const reasons = JSON.parse(
    fs.readFileSync(path.join(folder, 'survivors.json'), 'utf8'),
  ).flatMap(({ reason, faults }) =>
    faults.map((fault) => ({ ...fault, reason })),
  );
  const used = new Set();
  const leftOut = {};
  let changed = 0;

  const files = Object.entries(report.files).map(([name, about]) => {
    const now = path.join(root, name);
    if (!fs.existsSync(now) || fs.readFileSync(now, 'utf8') !== about.source) {
      changed += 1;
    }
    const lines = about.source.split('\n');
    const missed = [];
    let caught = 0;
    for (const mutant of about.mutants) {
      const { status, statusReason, location, replacement } = mutant;
      if (status === 'Ignored') {
        leftOut[statusReason] = (leftOut[statusReason] ?? 0) + 1;
      } else if (CAUGHT.includes(status)) {
        caught += 1;
      } else if (MISSED.includes(status)) {
        const found = {
          line: location.start.line,
          code: lines[location.start.line - 1].trim(),
          original: oneLine(textBetween(lines, location)),
          replacement: oneLine(replacement),
        };
        const known = reasons.findIndex(
          (item, index) =>
            item.file === name &&
            item.code === found.code &&
            item.replacement === found.replacement &&
            // the same can be done to a line in two places
            !used.has(index),
        );
        used.add(known);
        missed.push({ ...found, reason: reasons[known]?.reason ?? null });
      }
    }
    return {
      name,
      caught,
      valid: caught + missed.length,
      score: share(caught, caught + missed.length),
      missed: missed.sort((a, b) => a.line - b.line),
    };
  });

  const total = (key) => files.reduce((sum, item) => sum + item[key], 0);
  return {
    score: share(total('caught'), total('valid')),
    detected: total('caught'),
    valid: total('valid'),
    leftOut,
    // how many of the files are no longer as they were tested
    changed,
    measuredAt: fs.statSync(file).mtime.toISOString(),
    // reasons for faults that are caught by now, or no longer possible
    outdated: reasons.filter(
      ({ file: name }, index) =>
        !used.has(index) &&
        // not every run has to try all of the files
        (report.files[name] || !fs.existsSync(path.join(root, name))),
    ),
    files: files
      .filter(({ valid }) => valid)
      .sort((a, b) => b.missed.length - a.missed.length),
  };
}
