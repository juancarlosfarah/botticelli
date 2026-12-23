// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const builderConfig = readFileSync(
  path.resolve(__dirname, '../../electron-builder.yml'),
  'utf8',
);
// the indented lines under electronFuses: (Git may give Windows CRLF endings)
const fuses = builderConfig.match(
  /^electronFuses:\r?\n((?: {2}.*\r?\n)+)/m,
)?.[1];

describe('the packaged app', () => {
  it('cannot be run as plain Node.js', () => {
    expect(fuses).toBeDefined();
    for (const fuse of [
      'runAsNode',
      'enableNodeOptionsEnvironmentVariable',
      'enableNodeCliInspectArguments',
    ]) {
      expect(fuses).toMatch(new RegExp(`^ {2}${fuse}: false$`, 'm'));
    }
  });
});
