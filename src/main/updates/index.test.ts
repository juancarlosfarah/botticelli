// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UPDATES_CHANGED_CHANNEL } from '../../shared/channels';
import { writePreferences } from '../preferences';
import { releasePage } from './policy';

type Listener = (news?: unknown) => void;

const mocks = vi.hoisted(() => ({
  folder: '/nowhere',
  isPackaged: true,
  send: vi.fn(),
  openExternal: vi.fn(),
  info: vi.fn(),
  lock: vi.fn(),
  release: vi.fn(),
  listeners: {} as Record<string, (news?: unknown) => void>,
  updater: {
    checkForUpdates: vi.fn(),
    downloadUpdate: vi.fn(),
    quitAndInstall: vi.fn(),
  },
}));
vi.mock('electron', () => ({
  app: {
    get isPackaged(): boolean {
      return mocks.isPackaged;
    },
    getAppPath: (): string => mocks.folder,
    getPath: (): string => mocks.folder,
    getVersion: (): string => '1.0.0',
    releaseSingleInstanceLock: mocks.release,
    requestSingleInstanceLock: mocks.lock,
  },
  BrowserWindow: {
    getAllWindows: (): object[] => [{ webContents: { send: mocks.send } }],
  },
  shell: { openExternal: mocks.openExternal },
}));
vi.mock('electron-log/main', () => ({ default: { info: mocks.info } }));
vi.mock('electron-updater', () => ({
  autoUpdater: Object.assign(mocks.updater, {
    on: (name: string, listener: Listener): void => {
      mocks.listeners[name] = listener;
    },
  }),
}));

/** The module as after a start of the app: it remembers what it has heard. */
const start = (): Promise<typeof import('./index')> => {
  vi.resetModules();
  return import('./index');
};
/** A Mac with an app that is signed, which can install updates by itself. */
const sign = (): void =>
  fs.writeFileSync(
    path.join(mocks.folder, 'package.json'),
    JSON.stringify({ botticelliBuild: { macSigned: true } }),
  );
const NEXT = { version: '1.1.0' };

describe('updates', () => {
  const { platform } = process;
  const on = (value: NodeJS.Platform): void => {
    Object.defineProperty(process, 'platform', { value });
  };

  beforeEach(() => {
    mocks.folder = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-'));
    mocks.isPackaged = true;
    on('darwin');
    vi.resetAllMocks();
    mocks.updater.checkForUpdates.mockResolvedValue(null);
    mocks.updater.downloadUpdate.mockResolvedValue([]);
  });
  afterEach(() => {
    on(platform);
    vi.useRealTimers();
    fs.rmSync(mocks.folder, { recursive: true, force: true });
  });

  it('are installed only where the app can do that', async () => {
    const { updatesStatus } = await start();
    // without its own manifest, a copy does not know that it is signed
    expect(updatesStatus()).toEqual({
      mode: 'download-page',
      currentVersion: '1.0.0',
      checkForUpdates: true,
      state: { status: 'idle' },
    });
    sign();
    expect(updatesStatus().mode).toBe('install');
    mocks.isPackaged = false;
    expect(updatesStatus().mode).toBe('unavailable');
  });

  it('are not looked for by a copy that runs from source', async () => {
    mocks.isPackaged = false;
    vi.useFakeTimers();
    const { checkForUpdates, checkForUpdatesOnStart } = await start();
    expect((await checkForUpdates()).state).toEqual({ status: 'idle' });
    checkForUpdatesOnStart();
    vi.runAllTimers();
    expect(mocks.updater.checkForUpdates).not.toHaveBeenCalled();
  });

  it('are looked for after the start, unless that is turned off', async () => {
    vi.useFakeTimers();
    const { checkForUpdatesOnStart, preferencesFile } = await start();
    checkForUpdatesOnStart();
    vi.advanceTimersByTime(9_999);
    expect(mocks.updater.checkForUpdates).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(mocks.updater.checkForUpdates).toHaveBeenCalledTimes(1);

    writePreferences(preferencesFile(), { checkForUpdates: false });
    checkForUpdatesOnStart();
    vi.runAllTimers();
    expect(mocks.updater.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it('are told to the windows, from the check to the installation', async () => {
    sign();
    const updates = await start();
    await updates.checkForUpdates();
    // the second check listens to the same updater
    await updates.checkForUpdates();
    const { listeners, updater } = mocks;
    const states = (): unknown[] =>
      mocks.send.mock.calls.map(([channel, status]) => {
        expect(channel).toBe(UPDATES_CHANGED_CHANNEL);
        return status.state;
      });
    listeners['checking-for-update']();
    listeners['update-not-available']();
    expect(states()).toEqual([
      { status: 'checking' },
      { status: 'none', checkedAt: expect.stringMatching(/^\d{4}-.*Z$/) },
    ]);
    // nothing to get, and nothing to install
    const beforeQuit = vi.fn();
    await updates.getUpdate();
    updates.installUpdate(beforeQuit);
    expect(updater.downloadUpdate).not.toHaveBeenCalled();
    expect(beforeQuit).not.toHaveBeenCalled();

    mocks.send.mockClear();
    listeners['update-available'](NEXT);
    await updates.getUpdate();
    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
    expect(mocks.openExternal).not.toHaveBeenCalled();
    for (const percent of [0.4, 99.9]) {
      listeners['download-progress']({ percent });
    }
    listeners['update-downloaded'](NEXT);
    // the last news of the download can come after its end
    listeners['download-progress']({ percent: 100 });
    expect(states()).toEqual([
      {
        status: 'available',
        ...NEXT,
        releasePage: releasePage(NEXT.version),
      },
      { status: 'downloading', ...NEXT, percent: 0 },
      { status: 'downloading', ...NEXT, percent: 99 },
      { status: 'downloaded', ...NEXT },
    ]);
    updates.installUpdate(beforeQuit);
    expect(beforeQuit).toHaveBeenCalledTimes(1);
    expect(updater.quitAndInstall).toHaveBeenCalledTimes(1);
  });

  it('are started by an AppImage before it has ended, which must let them', async () => {
    const steps: string[] = [];
    const { updater, listeners } = mocks;
    mocks.release.mockImplementation(() => steps.push('release'));
    mocks.lock.mockImplementation(() => steps.push('lock'));
    const download = async (): Promise<typeof import('./index')> => {
      const updates = await start();
      await updates.checkForUpdates();
      listeners['update-downloaded'](NEXT);
      return updates;
    };
    updater.quitAndInstall.mockImplementation(() => steps.push('install'));
    on('win32');
    (await download()).installUpdate(() => undefined);
    expect(steps.splice(0)).toEqual(['install']);
    on('linux');
    (await download()).installUpdate(() => undefined);
    expect(steps.splice(0)).toEqual(['release', 'install']);
    // one that could not install anything goes on
    updater.quitAndInstall.mockImplementation(() => {
      steps.push('install');
      listeners.error(new Error('no room'));
    });
    (await download()).installUpdate(() => undefined);
    expect(steps).toEqual(['release', 'install', 'lock']);
  });

  it('are fetched from their page where the app cannot install them', async () => {
    const { checkForUpdates, getUpdate } = await start();
    await checkForUpdates();
    mocks.listeners['update-available'](NEXT);
    await getUpdate();
    expect(mocks.openExternal).toHaveBeenCalledWith(releasePage(NEXT.version));
    expect(mocks.updater.downloadUpdate).not.toHaveBeenCalled();
  });

  it('say why they failed, without the keys that a server may repeat', async () => {
    sign();
    const updates = await start();
    const state = (): unknown => updates.updatesStatus().state;
    const { checkForUpdates, downloadUpdate } = mocks.updater;
    checkForUpdates.mockRejectedValueOnce(new Error('no connection'));
    await updates.checkForUpdates();
    expect(state()).toEqual({ status: 'error', message: 'no connection' });

    mocks.listeners.error(new Error('Bearer abc.def.ghi-123456 refused'));
    expect(state()).toEqual({
      status: 'error',
      message: 'Bearer [redacted] refused',
    });

    mocks.listeners['update-available'](NEXT);
    downloadUpdate.mockRejectedValueOnce(new Error('the disk is full'));
    await updates.getUpdate();
    await vi.waitFor(() =>
      expect(state()).toEqual({ status: 'error', message: 'the disk is full' }),
    );
  });
});
