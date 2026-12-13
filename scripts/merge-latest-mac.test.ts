// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';

// @ts-expect-error: a plain JavaScript module, run by the build workflow
import { mergeLatestMac } from './merge-latest-mac.mjs';

// as electron-builder 24.6 writes them
const intel = yaml.load(`version: 1.0.0
files:
  - url: botticelli-1.0.0-mac-x64.zip
    sha512: aW50ZWwtemlw
    size: 101
  - url: botticelli-1.0.0-mac-x64.dmg
    sha512: aW50ZWwtZG1n
    size: 102
path: botticelli-1.0.0-mac-x64.zip
sha512: aW50ZWwtemlw
releaseDate: '2026-01-01T10:00:00.000Z'
`);
const appleSilicon = yaml.load(`version: 1.0.0
files:
  - url: botticelli-1.0.0-mac-arm64.zip
    sha512: YXJtLXppcA==
    size: 201
  - url: botticelli-1.0.0-mac-arm64.dmg
    sha512: YXJtLWRtZw==
    size: 202
path: botticelli-1.0.0-mac-arm64.zip
sha512: YXJtLXppcA==
releaseDate: '2026-01-01T10:05:00.000Z'
`);

describe('mergeLatestMac', () => {
  it('lists the downloads of both architectures', () => {
    const merged = mergeLatestMac(intel, appleSilicon);
    expect(merged.version).toBe('1.0.0');
    expect(merged.files.map((file: { url: string }) => file.url)).toEqual([
      'botticelli-1.0.0-mac-x64.zip',
      'botticelli-1.0.0-mac-x64.dmg',
      'botticelli-1.0.0-mac-arm64.zip',
      'botticelli-1.0.0-mac-arm64.dmg',
    ]);
    // what older updaters read stays the Intel build
    expect(merged.path).toBe('botticelli-1.0.0-mac-x64.zip');
    expect(merged.sha512).toBe('aW50ZWwtemlw');
  });

  it('writes YAML that reads back the same', () => {
    const merged = mergeLatestMac(intel, appleSilicon);
    expect(yaml.load(yaml.dump(merged, { lineWidth: -1 }))).toEqual(merged);
  });

  it('refuses builds of different versions', () => {
    expect(() =>
      mergeLatestMac(intel, { ...appleSilicon, version: '1.0.1' }),
    ).toThrow(/different versions/);
  });

  it('refuses the same build twice', () => {
    expect(() => mergeLatestMac(intel, intel)).toThrow(/listed twice/);
  });
});
