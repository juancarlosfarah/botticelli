// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_PREFERENCES,
  readPreferences,
  writePreferences,
} from './preferences';

describe('preferences', () => {
  let dir: string;
  let file: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-prefs-'));
    file = path.join(dir, 'nested', 'preferences.json');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('gives the defaults when there is no file', () => {
    expect(readPreferences(file)).toEqual(DEFAULT_PREFERENCES);
    expect(DEFAULT_PREFERENCES.checkForUpdates).toBe(true);
  });

  it('gives the defaults for a file it cannot read', () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '{ not json');
    expect(readPreferences(file)).toEqual(DEFAULT_PREFERENCES);
    fs.writeFileSync(file, '[]');
    expect(readPreferences(file)).toEqual(DEFAULT_PREFERENCES);
    fs.writeFileSync(file, '{"checkForUpdates": "no"}');
    expect(readPreferences(file)).toEqual(DEFAULT_PREFERENCES);
  });

  it('saves a change and reads it back', () => {
    expect(writePreferences(file, { checkForUpdates: false })).toEqual({
      checkForUpdates: false,
    });
    expect(readPreferences(file)).toEqual({ checkForUpdates: false });
    expect(fs.existsSync(`${file}.tmp`)).toBe(false);
  });

  it('ignores values of the wrong type', () => {
    writePreferences(file, { checkForUpdates: false });
    expect(
      writePreferences(file, {
        checkForUpdates: 'yes' as unknown as boolean,
      }),
    ).toEqual({ checkForUpdates: false });
  });
});
