// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';

/**
 * Voice input turns a recording into text with two programs: ffmpeg converts
 * it to 16 kHz mono WAV, and whisper.cpp's `whisper-cli` transcribes the WAV
 * with a Whisper model.
 *
 * Installers ship both programs in their resources folder, under `bin/` (see
 * `scripts/prepare-voice-tools.mjs` and `electron-builder.yml`). The model is
 * downloaded once, from the setup page, into the user data folder. In
 * development, the programs are in `resources/bin/<platform>-<arch>/`, and
 * ffmpeg can also come from the `ffmpeg-static` package.
 */
export const WHISPER_MODEL_FILE = 'ggml-base.bin';
export const WHISPER_MODEL_SIZE = 147_951_465;

export type VoiceToolPaths = {
  ffmpeg: string;
  whisper: string;
  model: string;
};

export type VoiceToolLocation = {
  /** `app.isPackaged`. */
  packaged: boolean;
  /** `process.resourcesPath`: the app's resources folder once packaged. */
  resourcesPath: string;
  /** `app.getAppPath()`: the repository's root in development. */
  appPath: string;
  /** `app.getPath('userData')`, where the model is downloaded. */
  userDataPath: string;
  platform: NodeJS.Platform;
  arch: string;
  /** The binary of the `ffmpeg-static` package, used in development. */
  devFfmpeg?: string | null;
};

const executable = (name: string, platform: NodeJS.Platform): string =>
  platform === 'win32' ? `${name}.exe` : name;

/** The folder of `resources/bin/` that holds one platform's programs. */
export const toolsFolder = (platform: string, arch: string): string =>
  `${platform}-${arch}`;

/** Where the speech-to-text tools should be, for a packaged app or in development. */
export function voiceToolPaths(
  location: VoiceToolLocation,
  exists: (filePath: string) => boolean = fs.existsSync,
): VoiceToolPaths {
  const bin = location.packaged
    ? path.join(location.resourcesPath, 'bin')
    : path.join(
        location.appPath,
        'resources',
        'bin',
        toolsFolder(location.platform, location.arch),
      );
  const ffmpeg = path.join(bin, executable('ffmpeg', location.platform));
  return {
    ffmpeg:
      !location.packaged && location.devFfmpeg && !exists(ffmpeg)
        ? location.devFfmpeg
        : ffmpeg,
    whisper: path.join(bin, executable('whisper-cli', location.platform)),
    model: path.join(location.userDataPath, 'models', WHISPER_MODEL_FILE),
  };
}

export type VoiceToolStatus = {
  ffmpeg: boolean;
  whisper: boolean;
  model: boolean;
  /** True when all three are present, so voice input can be transcribed. */
  available: boolean;
  /** What is missing, in words, for the setup page and the logs. */
  missing: string[];
};

type FileCheck = (filePath: string) => boolean;

/** A file that exists and, except on Windows, can be executed. */
export const isExecutableFile =
  (platform: NodeJS.Platform): FileCheck =>
  (filePath) => {
    try {
      if (!fs.statSync(filePath).isFile()) return false;
      if (platform !== 'win32') fs.accessSync(filePath, fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  };

/** Whether all of the model is there: a copy by hand can be cut short. */
export const isWholeModel: FileCheck = (filePath) => {
  try {
    return fs.statSync(filePath).size === WHISPER_MODEL_SIZE;
  } catch {
    return false;
  }
};

/** Which of the speech-to-text tools are present. */
export function voiceToolStatus(
  paths: VoiceToolPaths,
  platform: NodeJS.Platform,
  checks: { executable?: FileCheck; model?: FileCheck } = {},
): VoiceToolStatus {
  const canRun = checks.executable ?? isExecutableFile(platform);
  const ffmpeg = canRun(paths.ffmpeg);
  const whisper = canRun(paths.whisper);
  const model = (checks.model ?? isWholeModel)(paths.model);
  const missing = [
    ...(ffmpeg ? [] : ['ffmpeg']),
    ...(whisper ? [] : ['whisper.cpp']),
    ...(model ? [] : [`the Whisper model (${WHISPER_MODEL_FILE})`]),
  ];
  return { ffmpeg, whisper, model, available: missing.length === 0, missing };
}
