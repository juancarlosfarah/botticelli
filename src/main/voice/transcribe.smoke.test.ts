// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { WHISPER_MODEL, downloadVerified } from './model';
import { transcribeFile } from './transcribe';

/**
 * Runs the programs an installer ships on a recording of known speech, in the
 * way the app runs them. The build workflow sets these variables after it has
 * built whisper.cpp and prepared `resources/bin/`; elsewhere this is skipped.
 *
 * BOTTICELLI_SMOKE_TOOLS   the folder with ffmpeg and whisper-cli
 * BOTTICELLI_SMOKE_MODEL   the model file; downloaded there if missing
 * BOTTICELLI_SMOKE_SAMPLE  whisper.cpp's samples/jfk.mp3
 */
const tools = process.env.BOTTICELLI_SMOKE_TOOLS;
const model = process.env.BOTTICELLI_SMOKE_MODEL;
const sample = process.env.BOTTICELLI_SMOKE_SAMPLE;

const run = promisify(execFile);
const exe = (name: string): string =>
  path.resolve(
    tools ?? '',
    process.platform === 'win32' ? `${name}.exe` : name,
  );

const words = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

describe.skipIf(!tools || !model || !sample)('voice tools (smoke test)', () => {
  let dir: string;

  beforeAll(
    async () => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-smoke-'));
      if (!fs.existsSync(model as string)) {
        await downloadVerified({
          ...WHISPER_MODEL,
          dest: model as string,
          fetch: globalThis.fetch,
        });
      }
    },
    10 * 60 * 1000,
  );

  afterAll(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it('ffmpeg reads the WebM and Opus that the app records', async () => {
    const { stdout: demuxers } = await run(exe('ffmpeg'), [
      '-hide_banner',
      '-demuxers',
    ]);
    const { stdout: decoders } = await run(exe('ffmpeg'), [
      '-hide_banner',
      '-decoders',
    ]);
    expect(demuxers).toMatch(/matroska,webm/);
    expect(decoders).toMatch(/\sopus\s/);
  });

  it(
    'whisper.cpp transcribes a WebM recording',
    async () => {
      // record the sample as the app does: WebM with Opus
      const webm = path.join(dir, 'jfk.webm');
      try {
        await run(exe('ffmpeg'), [
          ...[
            '-hide_banner',
            '-loglevel',
            'error',
            '-y',
            '-i',
            sample as string,
          ],
          ...['-c:a', 'libopus', '-b:a', '48k', webm],
        ]);
      } catch {
        // builds without libopus have FFmpeg's own, experimental, encoder
        await run(exe('ffmpeg'), [
          ...[
            '-hide_banner',
            '-loglevel',
            'error',
            '-y',
            '-i',
            sample as string,
          ],
          ...['-c:a', 'opus', '-strict', '-2', '-ar', '48000', webm],
        ]);
      }

      const text = await transcribeFile({
        ffmpeg: exe('ffmpeg'),
        whisper: exe('whisper-cli'),
        model: model as string,
        input: webm,
        wavPath: path.join(dir, 'jfk_resampled.wav'),
      });
      expect(words(text)).toContain('ask not what your country can do for you');
    },
    10 * 60 * 1000,
  );
});
