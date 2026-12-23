// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { App, AppOptions } from './app';

/**
 * Updates without the internet: the news about them comes from the server for
 * files, and nothing is ever downloaded or installed. That part is the work
 * of a package, `electron-updater`, whose events the tests play.
 */

/** A copy of the app that can install updates, whatever the system. */
export const INSTALLS_UPDATES: AppOptions = {
  // on macOS, a signed one
  manifest: { botticelliBuild: { macSigned: true } },
  // on Linux, an AppImage
  env: { APPIMAGE: '/tmp/Botticelli.AppImage' },
};

/** The files that tell the app about a version, by path. */
export function newsOf(version: string): Record<string, string> {
  const file = `Botticelli-${version}.zip`;
  const sha512 = Buffer.alloc(64).toString('base64');
  const news = JSON.stringify({
    version,
    files: [{ url: file, sha512, size: 1 }],
    path: file,
    sha512,
    releaseDate: '2026-12-24T00:00:00.000Z',
  });
  return Object.fromEntries(
    ['', '-mac', '-linux'].map((system) => [
      `/updates/latest${system}.yml`,
      news,
    ]),
  );
}

/** Publishes a version where the app looks for updates. */
export function publish({ files }: App, version: string): void {
  for (const [file, news] of Object.entries(newsOf(version))) {
    files.content.set(file, news);
  }
}

type Updater = {
  emit(event: string, what: unknown): void;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(): void;
};
type WithUpdater = {
  __botticelliE2E: {
    appRequire(name: string): { autoUpdater: Updater };
    updater: string[];
  };
};

/**
 * Replaces what would download or install a version by a note of the request,
 * which `asked` returns.
 */
export const pretendToUpdate = (app: App): Promise<void> =>
  app.electron.evaluate(() => {
    const state = (globalThis as unknown as WithUpdater).__botticelliE2E;
    const { autoUpdater } = state.appRequire('electron-updater');
    state.updater = [];
    autoUpdater.downloadUpdate = async (): Promise<unknown[]> => {
      state.updater.push('download');
      return [];
    };
    autoUpdater.quitAndInstall = (): void => {
      state.updater.push('install');
    };
  });

/** What the app has asked of the package since `pretendToUpdate`. */
export const asked = (app: App): Promise<string[]> =>
  app.electron.evaluate(
    () => (globalThis as unknown as WithUpdater).__botticelliE2E.updater,
  );

/** An event of the package, such as the progress of a download. */
export const happens = (
  app: App,
  event: string,
  what: Record<string, unknown>,
): Promise<void> =>
  app.electron.evaluate(
    (_electronModule, [name, details]) => {
      const { appRequire } = (globalThis as unknown as WithUpdater)
        .__botticelliE2E;
      appRequire('electron-updater').autoUpdater.emit(name, details);
    },
    [event, what] as const,
  );
