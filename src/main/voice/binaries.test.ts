// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  VoiceToolLocation,
  WHISPER_MODEL_SIZE,
  isExecutableFile,
  isWholeModel,
  toolsFolder,
  voiceToolPaths,
  voiceToolStatus,
} from './binaries';

const location = (
  overrides: Partial<VoiceToolLocation> = {},
): VoiceToolLocation => ({
  packaged: true,
  resourcesPath: '/Applications/Botticelli.app/Contents/Resources',
  appPath: '/Applications/Botticelli.app/Contents/Resources/app',
  userDataPath: '/Users/someone/Library/Application Support/Botticelli',
  platform: 'darwin',
  arch: 'arm64',
  ...overrides,
});

describe('voiceToolPaths', () => {
  it('finds the programs in the resources folder of a packaged app', () => {
    expect(voiceToolPaths(location())).toEqual({
      ffmpeg: path.join(
        '/Applications/Botticelli.app/Contents/Resources',
        'bin',
        'ffmpeg',
      ),
      whisper: path.join(
        '/Applications/Botticelli.app/Contents/Resources',
        'bin',
        'whisper-cli',
      ),
      model: path.join(
        '/Users/someone/Library/Application Support/Botticelli',
        'models',
        'ggml-base.bin',
      ),
    });
  });

  it('adds .exe on Windows', () => {
    const paths = voiceToolPaths(
      location({
        platform: 'win32',
        arch: 'x64',
        resourcesPath: 'C:\\Program Files\\botticelli\\resources',
      }),
    );
    expect(path.basename(paths.ffmpeg)).toBe('ffmpeg.exe');
    expect(path.basename(paths.whisper)).toBe('whisper-cli.exe');
    expect(paths.model.endsWith('ggml-base.bin')).toBe(true);
  });

  it('uses resources/bin/<platform>-<arch> in development', () => {
    const paths = voiceToolPaths(
      location({ packaged: false, appPath: '/repo', platform: 'linux' }),
      () => true,
    );
    expect(paths.ffmpeg).toBe(
      path.join('/repo', 'resources', 'bin', 'linux-arm64', 'ffmpeg'),
    );
    expect(paths.whisper).toBe(
      path.join('/repo', 'resources', 'bin', 'linux-arm64', 'whisper-cli'),
    );
  });

  it('falls back to ffmpeg-static in development only', () => {
    const missing = (): boolean => false;
    expect(
      voiceToolPaths(
        location({ packaged: false, appPath: '/repo', devFfmpeg: '/ff' }),
        missing,
      ).ffmpeg,
    ).toBe('/ff');
    expect(
      voiceToolPaths(location({ devFfmpeg: '/ff' }), missing).ffmpeg,
    ).not.toBe('/ff');
  });

  it('names the folder as the build scripts do', () => {
    expect(toolsFolder('win32', 'x64')).toBe('win32-x64');
  });
});

describe('voiceToolStatus', () => {
  const paths = { ffmpeg: '/f', whisper: '/w', model: '/m' };

  it('is available when the programs and the model are present', () => {
    const status = voiceToolStatus(paths, 'darwin', {
      executable: () => true,
      model: () => true,
    });
    expect(status).toEqual({
      ffmpeg: true,
      whisper: true,
      model: true,
      available: true,
      missing: [],
    });
  });

  it('says what is missing', () => {
    const status = voiceToolStatus(paths, 'darwin', {
      executable: (file) => file === '/f',
      model: () => false,
    });
    expect(status.available).toBe(false);
    expect(status.missing).toEqual([
      'whisper.cpp',
      'the Whisper model (ggml-base.bin)',
    ]);
  });
});

describe('isWholeModel', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-model-'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('takes a file as large as the model, and none that is cut short', () => {
    const file = path.join(dir, 'ggml-base.bin');
    expect(isWholeModel(file)).toBe(false);
    fs.writeFileSync(file, 'GGML');
    expect(isWholeModel(file)).toBe(false);
    fs.truncateSync(file, WHISPER_MODEL_SIZE);
    expect(isWholeModel(file)).toBe(true);
  });
});

describe('isExecutableFile', () => {
  it('takes every file on Windows, which has no such permission', () => {
    expect(isExecutableFile('win32')(__filename)).toBe(true);
    expect(isExecutableFile('win32')(__dirname)).toBe(false);
  });

  it('takes a program on every system', () => {
    for (const platform of ['darwin', 'win32', 'linux'] as const) {
      expect(isExecutableFile(platform)(process.execPath)).toBe(true);
    }
  });

  let dir: string | undefined;
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it.skipIf(process.platform === 'win32')(
    'needs the execute permission outside Windows',
    () => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-bin-'));
      const file = path.join(dir, 'tool');
      fs.writeFileSync(file, '#!/bin/sh\n');
      fs.chmodSync(file, 0o644);
      expect(isExecutableFile('linux')(file)).toBe(false);
      fs.chmodSync(file, 0o755);
      expect(isExecutableFile('linux')(file)).toBe(true);
      expect(isExecutableFile('linux')(dir)).toBe(false);
      expect(isExecutableFile('linux')(path.join(dir, 'none'))).toBe(false);
    },
  );
});
