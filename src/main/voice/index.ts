// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { app, net } from 'electron';
import log from 'electron-log/main';

import {
  VoiceToolPaths,
  VoiceToolStatus,
  voiceToolPaths,
  voiceToolStatus,
} from './binaries';
import { DownloadProgress, WHISPER_MODEL, downloadVerified } from './model';

/**
 * The binary of the `ffmpeg-static` package, for development. Installers do
 * not have that package.
 */
const devFfmpeg = (): string | null =>
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require('ffmpeg-static');

/** Where this copy of the app keeps its speech-to-text tools, and which are present. */
export function currentVoiceTools(): {
  paths: VoiceToolPaths;
  status: VoiceToolStatus;
} {
  const paths = voiceToolPaths({
    packaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    appPath: app.getAppPath(),
    userDataPath: app.getPath('userData'),
    platform: process.platform,
    arch: process.arch,
    devFfmpeg: app.isPackaged ? null : devFfmpeg(),
  });
  return { paths, status: voiceToolStatus(paths, process.platform) };
}

let download: Promise<void> | null = null;
const listeners = new Set<(progress: DownloadProgress) => void>();

export const isDownloading = (): boolean => download !== null;

/**
 * Downloads the Whisper model into the user data folder. A second call while
 * a download runs waits for the same download.
 */
export async function downloadWhisperModel(
  onProgress?: (progress: DownloadProgress) => void,
): Promise<void> {
  const { paths, status } = currentVoiceTools();
  // it can have arrived just before somebody wants to wait for it
  if (status.model) return;
  if (onProgress) listeners.add(onProgress);
  if (!download) {
    log.info('[voice] downloading the Whisper model');
    download = downloadVerified({
      ...WHISPER_MODEL,
      dest: paths.model,
      fetch: (url, init) => net.fetch(url, init),
      onProgress: (progress) => listeners.forEach((notify) => notify(progress)),
    })
      .then(() => log.info('[voice] the Whisper model is ready'))
      .finally(() => {
        download = null;
        listeners.clear();
      });
  }
  await download;
}
