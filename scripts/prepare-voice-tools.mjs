#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Puts the speech-to-text programs where electron-builder packages them:
 * resources/bin/<platform>-<arch>/ffmpeg and whisper-cli, with their licences
 * in resources/licenses/.
 *
 *   node scripts/prepare-voice-tools.mjs [--whisper <path to whisper-cli>]
 *     [--whisper-src <whisper.cpp checkout>] [--strict] [--record]
 *
 * ffmpeg is the binary that the ffmpeg-static package downloads for this
 * platform during `yarn install` (FFmpeg 6.0, release b6.0 of ffmpeg-static).
 * Its SHA-256 checksum must match scripts/voice-tools.json.
 *
 * whisper-cli is built from the whisper.cpp commit in voice-tools.json by
 * scripts/build-whisper.sh. Without --whisper, voice input is unavailable in
 * the build.
 *
 * --strict  fail when voice-tools.json has no checksum for this platform
 *           (release builds); otherwise this only warns
 * --record  print this platform's ffmpeg checksum, for voice-tools.json
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { values } = parseArgs({
  options: {
    whisper: { type: 'string' },
    'whisper-src': { type: 'string' },
    strict: { type: 'boolean', default: false },
    record: { type: 'boolean', default: false },
  },
});

const pins = JSON.parse(
  fs.readFileSync(path.join(root, 'scripts', 'voice-tools.json'), 'utf8'),
);
const key = `${process.platform}-${process.arch}`;
const exe = (name) => (process.platform === 'win32' ? `${name}.exe` : name);
const bin = path.join(root, 'resources', 'bin', key);
const licenses = path.join(root, 'resources', 'licenses');

const sha256 = (file) =>
  createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const fail = (message) => {
  console.error(`prepare-voice-tools: ${message}`);
  process.exit(1);
};
const install = (from, to, mode) => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  if (mode) fs.chmodSync(to, mode);
  console.log(`  ${path.relative(root, to)}`);
};

// ffmpeg
const ffmpeg = require('ffmpeg-static');
if (!ffmpeg || !fs.existsSync(ffmpeg)) {
  fail(`ffmpeg-static has no binary for ${key}: run yarn install`);
}
const digest = sha256(ffmpeg);
if (values.record) {
  console.log(`"${key}": "${digest}"`);
  process.exit(0);
}
const expected = pins.ffmpeg.sha256[key];
if (!expected) {
  const message = `scripts/voice-tools.json has no checksum for ffmpeg on ${key}; this binary's is ${digest}`;
  if (values.strict) fail(message);
  // an annotation in GitHub Actions, a plain warning elsewhere
  console.warn(`::warning::${message}`);
} else if (expected !== digest) {
  fail(
    `ffmpeg for ${key} does not match its checksum in scripts/voice-tools.json`,
  );
}
console.log(`Voice tools for ${key}:`);
install(ffmpeg, path.join(bin, exe('ffmpeg')), 0o755);
for (const [suffix, name] of [
  ['.LICENSE', 'LICENSE'],
  ['.README', 'README'],
]) {
  if (fs.existsSync(`${ffmpeg}${suffix}`)) {
    install(`${ffmpeg}${suffix}`, path.join(licenses, 'ffmpeg', name));
  }
}

// whisper-cli
if (values.whisper) {
  if (!fs.existsSync(values.whisper))
    fail(`no whisper-cli at ${values.whisper}`);
  install(values.whisper, path.join(bin, exe('whisper-cli')), 0o755);
  if (values['whisper-src']) {
    install(
      path.join(values['whisper-src'], 'LICENSE'),
      path.join(licenses, 'whisper.cpp', 'LICENSE'),
    );
  }
} else {
  console.warn('No --whisper: this build will have no voice input.');
}

// what the programs are, and where their sources are
const whisper = pins['whisper.cpp'];
fs.mkdirSync(licenses, { recursive: true });
fs.writeFileSync(
  path.join(licenses, 'README.md'),
  `# Programs included with Botticelli

Botticelli runs these programs, unchanged, for voice input. They are separate
programs with their own licences.

- **FFmpeg ${pins.ffmpeg.version}** converts recordings to WAV. The binary comes from
  ${pins.ffmpeg.source}
  Its licence and build information are in \`ffmpeg/\`. The source code of
  FFmpeg ${pins.ffmpeg.version} is at https://ffmpeg.org/releases/ffmpeg-${pins.ffmpeg.version}.tar.xz
- **whisper.cpp ${whisper.version}** (\`whisper-cli\`) transcribes them. It is built,
  under the MIT licence in \`whisper.cpp/LICENSE\`, from
  ${whisper.repository}/tree/${whisper.commit}

The Whisper model is not included: Botticelli downloads it when you ask, from
${pins.model.url}
(OpenAI's Whisper "base" model, MIT licence, converted for whisper.cpp).
`,
);
console.log(`  ${path.relative(root, path.join(licenses, 'README.md'))}`);
