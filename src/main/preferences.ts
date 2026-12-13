// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';

/**
 * Preferences of the app itself, shared by everyone who signs in on this
 * computer, kept in `preferences.json` in the user data folder. (Settings that
 * belong to a researcher are in the database.)
 */
export type AppPreferences = {
  /** Look for a new version on GitHub when the app starts. */
  checkForUpdates: boolean;
};

export const DEFAULT_PREFERENCES: AppPreferences = {
  checkForUpdates: true,
};

const isPreferences = (value: unknown): value is Partial<AppPreferences> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reads the preferences; a missing or unreadable file gives the defaults. */
export function readPreferences(file: string): AppPreferences {
  try {
    const stored: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!isPreferences(stored)) return { ...DEFAULT_PREFERENCES };
    return {
      checkForUpdates:
        typeof stored.checkForUpdates === 'boolean'
          ? stored.checkForUpdates
          : DEFAULT_PREFERENCES.checkForUpdates,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

/** Saves a change, keeping the other preferences, and returns the result. */
export function writePreferences(
  file: string,
  change: Partial<AppPreferences>,
): AppPreferences {
  const next = { ...readPreferences(file) };
  if (typeof change.checkForUpdates === 'boolean') {
    next.checkForUpdates = change.checkForUpdates;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`);
  fs.renameSync(temporary, file);
  return next;
}
