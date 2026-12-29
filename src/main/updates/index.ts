// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { UPDATES_CHANGED_CHANNEL } from '@shared/channels';
import { UpdateState, UpdatesStatusResponse } from '@shared/interfaces/Setup';
import { reasonOf } from '@shared/redact';
import { BrowserWindow, app, shell } from 'electron';
import log from 'electron-log/main';
import { autoUpdater } from 'electron-updater';
import fs from 'fs';
import path from 'path';

import { readPreferences } from '../preferences';
import { isMacSigned, releasePage, updateMode } from './policy';

/**
 * Updates come from the GitHub Releases of the repository (the feed that
 * electron-builder writes into `app-update.yml`). Nothing is downloaded
 * without the researcher's click, and the notice appears on the researcher's
 * home page, never on a participant's screen.
 */

export const preferencesFile = (): string =>
  path.join(app.getPath('userData'), 'preferences.json');

let state: UpdateState = { status: 'idle' };

function packagedManifest(): unknown {
  try {
    return JSON.parse(
      fs.readFileSync(path.join(app.getAppPath(), 'package.json'), 'utf8'),
    );
  } catch {
    return null;
  }
}

const currentMode = (): UpdatesStatusResponse['mode'] =>
  updateMode({
    packaged: app.isPackaged,
    platform: process.platform,
    appImage: Boolean(process.env.APPIMAGE),
    macSigned: isMacSigned(packagedManifest()),
  });

export function updatesStatus(): UpdatesStatusResponse {
  return {
    mode: currentMode(),
    currentVersion: app.getVersion(),
    checkForUpdates: readPreferences(preferencesFile()).checkForUpdates,
    state,
  };
}

function setState(next: UpdateState): void {
  state = next;
  const status = updatesStatus();
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(UPDATES_CHANGED_CHANNEL, status);
  }
}

let listening = false;
function listen(): void {
  if (listening) return;
  listening = true;
  autoUpdater.logger = log;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => setState({ status: 'checking' }));
  autoUpdater.on('update-not-available', () =>
    setState({ status: 'none', checkedAt: new Date().toISOString() }),
  );
  autoUpdater.on('update-available', (info) =>
    setState({
      status: 'available',
      version: info.version,
      releasePage: releasePage(info.version),
    }),
  );
  autoUpdater.on('download-progress', (progress) => {
    if (state.status === 'available' || state.status === 'downloading') {
      setState({
        status: 'downloading',
        version: state.version,
        percent: Math.floor(progress.percent),
      });
    }
  });
  autoUpdater.on('update-downloaded', (info) =>
    setState({ status: 'downloaded', version: info.version }),
  );
  autoUpdater.on('error', (error) =>
    setState({ status: 'error', message: reasonOf(error) }),
  );
}

/** Asks GitHub whether there is a newer version. */
export async function checkForUpdates(): Promise<UpdatesStatusResponse> {
  if (currentMode() === 'unavailable') return updatesStatus();
  listen();
  try {
    await autoUpdater.checkForUpdates();
  } catch (error) {
    setState({ status: 'error', message: reasonOf(error) });
  }
  return updatesStatus();
}

/** Downloads the new version, or opens its page where the app cannot install it. */
export async function getUpdate(): Promise<UpdatesStatusResponse> {
  if (state.status !== 'available') return updatesStatus();
  if (currentMode() === 'install') {
    autoUpdater
      .downloadUpdate()
      .catch((error) =>
        setState({ status: 'error', message: reasonOf(error) }),
      );
  } else {
    await shell.openExternal(state.releasePage);
  }
  return updatesStatus();
}

/** Quits and installs a downloaded version; `beforeQuit` lets windows close on macOS. */
export function installUpdate(beforeQuit: () => void): void {
  if (state.status !== 'downloaded') return;
  beforeQuit();
  // An AppImage starts its new version before it has ended. The new one would
  // take that for a second start, and end.
  const isLinux = process.platform === 'linux';
  if (isLinux) app.releaseSingleInstanceLock();
  autoUpdater.quitAndInstall();
  // it goes on if nothing could be installed
  if (isLinux && updatesStatus().state.status === 'error') {
    app.requestSingleInstanceLock();
  }
}

/** Checks once, shortly after start, unless the researcher turned it off. */
export function checkForUpdatesOnStart(): void {
  if (currentMode() === 'unavailable') return;
  if (!readPreferences(preferencesFile()).checkForUpdates) {
    log.info('[updates] checking for updates is turned off');
    return;
  }
  setTimeout(() => void checkForUpdates(), 10_000);
}
