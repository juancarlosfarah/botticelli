// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

// config/postinstall.js
/**
 * Runs after `yarn install`: rebuilds `sqlite3` for the current Electron
 * version.
 *
 * The speech-to-text programs are no longer copied here: run
 * `yarn prepare:voice` (scripts/prepare-voice-tools.mjs) to put them in
 * resources/bin/ for a build. In development, ffmpeg-static's binary is used
 * when they are missing.
 */

const { execSync } = require('child_process');

try {
  console.log('[POSTINSTALL] Rebuilding native module: sqlite3');
  execSync('npx electron-rebuild -f -w sqlite3', { stdio: 'inherit' });
} catch (err) {
  console.error('[POSTINSTALL] Failed to rebuild sqlite3:', err.message);
}
