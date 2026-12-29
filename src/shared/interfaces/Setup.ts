// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

/** Voice input: which speech-to-text tools this copy of the app has. */
export type VoiceStatusResponse = {
  ffmpeg: boolean;
  whisper: boolean;
  model: boolean;
  available: boolean;
  missing: string[];
  /** The size of the model download, in bytes. */
  modelSize: number;
  /** Whether the model is being downloaded. */
  downloading: boolean;
};

export type VoiceModelProgress = { received: number; total: number };

export type SetupActionResponse = { ok: true } | { ok: false; error: string };

/**
 * What this copy of the app can do with a new version: install it itself,
 * open its page so it can be downloaded, or nothing (in development).
 */
export type UpdateMode = 'install' | 'download-page' | 'unavailable';

export type UpdateState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'none'; checkedAt: string }
  | { status: 'available'; version: string; releasePage: string }
  | { status: 'downloading'; version: string; percent: number }
  | { status: 'downloaded'; version: string }
  | { status: 'error'; message: string };

export type UpdatesStatusResponse = {
  mode: UpdateMode;
  currentVersion: string;
  checkForUpdates: boolean;
  state: UpdateState;
};

export type SetAppPreferencesParams = { checkForUpdates?: boolean };
