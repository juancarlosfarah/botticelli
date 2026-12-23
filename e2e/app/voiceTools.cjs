// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Stands in for the two programs that turn a recording into text. The app
 * calls them as it calls the real ones: `bootstrap.cjs` runs this file
 * instead, with the program's name before its arguments.
 *
 * - `ffmpeg` writes a WAV file that holds the recording as it came.
 * - `whisper-cli` writes the next text from `transcripts.json` beside it, as
 *   whisper.cpp does, or fails with the error given there. While there is a
 *   file `transcribing`, it is still at work.
 *
 * Both note what they were called with in `voice.jsonl`. The real programs
 * have a test of their own: `src/main/voice/transcribe.smoke.test.ts`.
 */
const { createHash } = require('crypto');
const fs = require('fs');
const path = require('path');

const [program, ...args] = process.argv.slice(2);
const root = path.dirname(__dirname);
const valueOf = (option) => args[args.indexOf(option) + 1];

const fail = (text) => {
  process.stderr.write(`${text}\n`);
  process.exit(1);
};

const input = valueOf(program === 'ffmpeg' ? '-i' : '-f');
if (!fs.existsSync(input)) fail(`${input}: No such file or directory`);
const recording = fs.readFileSync(input);
fs.appendFileSync(
  path.join(root, 'voice.jsonl'),
  `${JSON.stringify({
    program,
    args,
    input,
    bytes: recording.length,
    begins: recording.subarray(0, 4).toString('hex'),
    hash: createHash('sha256').update(recording).digest('hex'),
  })}\n`,
);

if (program === 'ffmpeg') {
  fs.writeFileSync(args[args.length - 1], recording);
} else {
  const pause = new Int32Array(new SharedArrayBuffer(4));
  const latest = Date.now() + 30_000;
  while (
    fs.existsSync(path.join(root, 'transcribing')) &&
    Date.now() < latest
  ) {
    Atomics.wait(pause, 0, 0, 50);
  }
  const file = path.join(root, 'transcripts.json');
  const [next, ...others] = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : [];
  fs.writeFileSync(file, JSON.stringify(others));
  if (next?.error) fail(next.error);
  // it begins each segment with a space, on a line of its own
  fs.writeFileSync(`${input}.txt`, next ?? ' A simulated transcript.\n');
}
