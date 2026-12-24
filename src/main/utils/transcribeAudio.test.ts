// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { transcribeAudio } from './transcribeAudio';

const home = vi.hoisted(() => ({ folder: '/nowhere' }));
const voice = vi.hoisted(() => ({
  status: { available: true, missing: [] as string[] },
  transcribeFile: vi.fn(),
}));
vi.mock('electron', () => ({ app: { getPath: (): string => home.folder } }));
vi.mock('electron-log/main', () => ({ default: { info: vi.fn() } }));
vi.mock('../voice', () => ({
  currentVoiceTools: (): object => ({ paths: {}, status: voice.status }),
}));
vi.mock('../voice/transcribe', () => ({
  transcribeFile: voice.transcribeFile,
}));

const recordings = (...names: string[]): string =>
  path.join(home.folder, 'saved_audios', ...names);

beforeEach(() => {
  home.folder = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-voice-'));
  voice.status = { available: true, missing: [] };
  voice.transcribeFile.mockReset().mockResolvedValue('Around the lake.');
  fs.mkdirSync(recordings());
  fs.writeFileSync(recordings('one.webm'), 'a sound');
  fs.writeFileSync(path.join(home.folder, 'other.webm'), 'something else');
});
afterEach(() => {
  fs.rmSync(home.folder, { recursive: true, force: true });
});

it('says what a recording says', async () => {
  await expect(
    transcribeAudio({ blobPath: recordings('one.webm'), audioId: 'one' }),
  ).resolves.toBe('Around the lake.');
  expect(voice.transcribeFile).toHaveBeenCalledWith({
    input: recordings('one.webm'),
    wavPath: recordings('one_resampled.wav'),
  });
});

it('says which tools are missing', async () => {
  voice.status = { available: false, missing: ['ffmpeg', 'model'] };
  await expect(
    transcribeAudio({ blobPath: recordings('one.webm'), audioId: 'one' }),
  ).rejects.toThrow(
    new Error(
      'Voice input is not set up: ffmpeg, model missing. Open Settings, then Set up Botticelli.',
    ),
  );
  expect(voice.transcribeFile).not.toHaveBeenCalled();
});

it('reads recordings only', async () => {
  const outside = 'The recording is not in the recordings folder.';
  for (const [names, audioId, reason] of [
    [['one.webm'], '../one', 'Invalid recording id.'],
    [['..', 'other.webm'], 'one', outside],
    // the folder itself
    [[], 'one', outside],
    [['two.webm'], 'two', 'The recording was not found.'],
  ] as const) {
    await expect(
      transcribeAudio({ blobPath: recordings(...names), audioId }),
    ).rejects.toThrow(new Error(reason));
  }
  expect(voice.transcribeFile).not.toHaveBeenCalled();
});
