// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { RELEASES_URL, isMacSigned, releasePage, updateMode } from './policy';

describe('updateMode', () => {
  const base = {
    packaged: true,
    appImage: false,
    macSigned: false,
  };

  it('does nothing in development', () => {
    for (const platform of ['darwin', 'win32', 'linux'] as const) {
      expect(updateMode({ ...base, packaged: false, platform })).toBe(
        'unavailable',
      );
    }
  });

  it('installs on Windows', () => {
    expect(updateMode({ ...base, platform: 'win32' })).toBe('install');
  });

  it('installs on macOS only when signed', () => {
    expect(updateMode({ ...base, platform: 'darwin' })).toBe('download-page');
    expect(updateMode({ ...base, platform: 'darwin', macSigned: true })).toBe(
      'install',
    );
  });

  it('installs on Linux only as an AppImage', () => {
    expect(updateMode({ ...base, platform: 'linux' })).toBe('download-page');
    expect(updateMode({ ...base, platform: 'linux', appImage: true })).toBe(
      'install',
    );
  });

  it('does nothing elsewhere', () => {
    expect(updateMode({ ...base, platform: 'freebsd' })).toBe('unavailable');
  });
});

describe('releasePage', () => {
  it('links to the release of a version', () => {
    expect(releasePage('1.2.3')).toBe(`${RELEASES_URL}/tag/v1.2.3`);
    expect(releasePage('1.0.0-beta.2')).toBe(
      `${RELEASES_URL}/tag/v1.0.0-beta.2`,
    );
  });

  it('links to all releases for anything else', () => {
    expect(releasePage('1.0.0/../../evil')).toBe(RELEASES_URL);
    expect(releasePage('javascript:alert(1)')).toBe(RELEASES_URL);
    expect(releasePage('')).toBe(RELEASES_URL);
  });
});

describe('isMacSigned', () => {
  it('reads the flag the build workflow writes', () => {
    expect(isMacSigned({ botticelliBuild: { macSigned: true } })).toBe(true);
    expect(isMacSigned({ botticelliBuild: { macSigned: 'true' } })).toBe(true);
  });

  it('is false without it', () => {
    expect(isMacSigned(null)).toBe(false);
    expect(isMacSigned({ name: 'botticelli' })).toBe(false);
    expect(isMacSigned({ botticelliBuild: { macSigned: 'false' } })).toBe(
      false,
    );
    expect(isMacSigned({ botticelliBuild: true })).toBe(false);
  });
});
