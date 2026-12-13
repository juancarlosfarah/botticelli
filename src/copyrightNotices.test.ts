// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { execFileSync } from 'child_process';
import { existsSync, readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

/**
 * Each source file starts with two lines that name its copyright holder and
 * its licence (see CONTRIBUTING.md). A shebang or a doctype may come first.
 * Vendored files keep their own notices.
 */

const root = path.resolve(__dirname, '..');

const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs|css|html|sh)$/;
const VENDORED = /^(\.yarn|unpacked-app)\//;
const NOTICE = [
  /SPDX-FileCopyrightText: \d{4} the Botticelli authors\b/,
  /SPDX-License-Identifier: AGPL-3\.0-only\b/,
];

const trackedSourceFiles = (): string[] =>
  execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter((file) => SOURCE.test(file) && !VENDORED.test(file))
    .filter((file) => existsSync(path.join(root, file)));

describe('copyright notices', () => {
  it('start every source file', () => {
    const files = trackedSourceFiles();
    const missing = files.filter((file) => {
      const top = readFileSync(path.join(root, file), 'utf8')
        .split('\n')
        .slice(0, 3)
        .join('\n');
      return !NOTICE.every((line) => line.test(top));
    });
    expect(files.length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });
});
