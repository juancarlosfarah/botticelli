// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { execFile } from 'child_process';
import { readFile } from 'fs/promises';

/**
 * Transcription with the programs that installers ship. This file does not
 * use Electron, so the CI can run it against the binaries it builds (see
 * `transcribe.smoke.test.ts`).
 *
 * Errors never include what the programs print on standard output: whisper.cpp
 * prints the transcript there, and transcripts are participants' words.
 */

const TEN_MINUTES = 10 * 60 * 1000;

type Run = (
  file: string,
  args: string[],
  timeoutMs: number,
) => Promise<{ stderr: string }>;

const run: Run = (file, args, timeoutMs) =>
  new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 32 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        if (error) {
          const tail = String(stderr ?? '')
            .trim()
            .split(/\r?\n/)
            .slice(-5)
            .join('\n');
          const reason = error.killed
            ? 'it took too long'
            : `exit code ${error.code ?? 'unknown'}`;
          reject(
            new Error(`${file} failed (${reason})${tail ? `:\n${tail}` : ''}`),
          );
          return;
        }
        resolve({ stderr: String(stderr ?? '') });
      },
    );
  });

/** The arguments that convert a recording to the 16 kHz mono WAV whisper.cpp reads. */
export const ffmpegArgs = (input: string, wavPath: string): string[] => [
  '-hide_banner',
  '-loglevel',
  'error',
  '-nostdin',
  '-y',
  '-i',
  input,
  '-vn',
  '-ac',
  '1',
  '-ar',
  '16000',
  '-c:a',
  'pcm_s16le',
  '-f',
  'wav',
  wavPath,
];

/** The arguments that make whisper.cpp write the text to `<wavPath>.txt`. */
export const whisperArgs = (
  model: string,
  wavPath: string,
  language = 'auto',
): string[] => [
  '-m',
  model,
  '-f',
  wavPath,
  '-l',
  language,
  '-nt',
  '-np',
  '-otxt',
];

/** whisper.cpp writes one line per segment: join them into one paragraph. */
export const joinSegments = (text: string): string =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ');

export type TranscribeFileOptions = {
  ffmpeg: string;
  whisper: string;
  model: string;
  /** The recording, in any format ffmpeg reads (the app records WebM). */
  input: string;
  /** Where to write the WAV; the text goes to `<wavPath>.txt`. */
  wavPath: string;
  /** A language code, or "auto" to detect it. */
  language?: string;
  timeoutMs?: number;
  run?: Run;
};

/** Converts a recording with ffmpeg, then transcribes it with whisper.cpp. */
export async function transcribeFile({
  ffmpeg,
  whisper,
  model,
  input,
  wavPath,
  language = 'auto',
  timeoutMs = TEN_MINUTES,
  run: runProgram = run,
}: TranscribeFileOptions): Promise<string> {
  await runProgram(ffmpeg, ffmpegArgs(input, wavPath), timeoutMs);
  await runProgram(whisper, whisperArgs(model, wavPath, language), timeoutMs);
  return joinSegments(await readFile(`${wavPath}.txt`, 'utf8'));
}
