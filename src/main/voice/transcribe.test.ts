// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  ffmpegArgs,
  joinSegments,
  transcribeFile,
  whisperArgs,
} from './transcribe';

describe('arguments', () => {
  it('asks ffmpeg for 16 kHz mono 16-bit WAV', () => {
    const args = ffmpegArgs('in.webm', 'out.wav');
    expect(args.slice(-10)).toEqual([
      '-vn',
      '-ac',
      '1',
      '-ar',
      '16000',
      '-c:a',
      'pcm_s16le',
      '-f',
      'wav',
      'out.wav',
    ]);
    expect(args).toContain('-nostdin');
    expect(args[args.indexOf('-i') + 1]).toBe('in.webm');
  });

  it('asks whisper.cpp for plain text without timestamps', () => {
    expect(whisperArgs('m.bin', 'a.wav')).toEqual([
      '-m',
      'm.bin',
      '-f',
      'a.wav',
      '-l',
      'auto',
      '-nt',
      '-np',
      '-otxt',
    ]);
    expect(whisperArgs('m.bin', 'a.wav', 'fr')).toContain('fr');
  });
});

describe('joinSegments', () => {
  it('joins the lines whisper.cpp writes into one paragraph', () => {
    expect(joinSegments(' And so, my fellow Americans,\r\n ask not\n\n')).toBe(
      'And so, my fellow Americans, ask not',
    );
    expect(joinSegments('\n \n')).toBe('');
  });
});

// stand-ins for the two programs: shell scripts, so not on Windows
describe.skipIf(process.platform === 'win32')('transcribeFile', () => {
  let dir: string;
  const script = (name: string, body: string): string => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, `#!/bin/sh\n${body}\n`);
    fs.chmodSync(file, 0o755);
    return file;
  };

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-transcribe-'));
    fs.writeFileSync(path.join(dir, 'in.webm'), 'audio');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('converts, transcribes and reads the text', async () => {
    // the last argument of ffmpeg is the WAV; whisper.cpp's -f comes 4th
    const ffmpeg = script(
      'ffmpeg',
      'for a; do last="$a"; done; echo wav > "$last"',
    );
    const whisper = script(
      'whisper-cli',
      'printf " Ask not\\n what your country\\n" > "$4.txt"; echo "[00:00] the transcript"',
    );
    const wavPath = path.join(dir, 'a_resampled.wav');
    const text = await transcribeFile({
      ffmpeg,
      whisper,
      model: path.join(dir, 'model.bin'),
      input: path.join(dir, 'in.webm'),
      wavPath,
    });
    expect(text).toBe('Ask not what your country');
    expect(fs.readFileSync(wavPath, 'utf8')).toBe('wav\n');
  });

  it('reports the end of standard error, never standard output', async () => {
    const ffmpeg = script(
      'ffmpeg',
      'echo "the participant said this"; echo "Invalid data found" >&2; exit 1',
    );
    await expect(
      transcribeFile({
        ffmpeg,
        whisper: '/nonexistent',
        model: '/nonexistent',
        input: path.join(dir, 'in.webm'),
        wavPath: path.join(dir, 'a.wav'),
      }),
    ).rejects.toThrow(/exit code 1\):\nInvalid data found$/);
    await expect(
      transcribeFile({
        ffmpeg,
        whisper: '/nonexistent',
        model: '/nonexistent',
        input: path.join(dir, 'in.webm'),
        wavPath: path.join(dir, 'a.wav'),
      }),
    ).rejects.not.toThrow(/participant/);
  });

  it('says so if a program was ended, and if it says nothing', async () => {
    const ffmpeg = script('ffmpeg', 'kill -9 $$');
    await expect(
      transcribeFile({
        ffmpeg,
        whisper: '/nonexistent',
        model: '/nonexistent',
        input: path.join(dir, 'in.webm'),
        wavPath: path.join(dir, 'a.wav'),
      }),
    ).rejects.toThrow(/ffmpeg failed \(exit code unknown\)$/);
  });

  it('stops a program that takes too long', async () => {
    const ffmpeg = script('ffmpeg', 'sleep 5');
    await expect(
      transcribeFile({
        ffmpeg,
        whisper: '/nonexistent',
        model: '/nonexistent',
        input: path.join(dir, 'in.webm'),
        wavPath: path.join(dir, 'a.wav'),
        timeoutMs: 200,
      }),
    ).rejects.toThrow(/took too long/);
  });
});
