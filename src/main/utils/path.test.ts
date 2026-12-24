// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, expect, it, vi } from 'vitest';

import { getUserAudioPath, isFileId } from './path';

const home = vi.hoisted(() => ({ folder: '/nowhere' }));
vi.mock('electron', () => ({
  app: {
    getPath: (name: string): string =>
      name === 'userData' ? home.folder : '/nowhere',
  },
}));

describe('getUserAudioPath', () => {
  it('makes the folder of the recordings when it is needed', () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-path-'));
    try {
      home.folder = path.join(parent, 'not there yet');
      const folder = path.join(home.folder, 'saved_audios');
      expect(getUserAudioPath()).toBe(folder);
      expect(fs.readdirSync(folder)).toEqual([]);
      expect(getUserAudioPath('a.webm')).toBe(path.join(folder, 'a.webm'));
    } finally {
      fs.rmSync(parent, { recursive: true, force: true });
    }
  });
});

describe('isFileId', () => {
  it('accepts the ids of recordings and messages', () => {
    expect(isFileId('0b6c1f3e-9c1a-4c4e-9a43-1d2f3e4a5b6c')).toBe(true);
    expect(isFileId('a1')).toBe(true);
  });

  it('refuses paths and other values', () => {
    for (const value of [
      '',
      '..',
      '../x',
      'a/b',
      'a\\b',
      'C:',
      'a.webm',
      ' a',
      'x'.repeat(101),
      1,
      null,
      undefined,
      {},
    ]) {
      expect(isFileId(value)).toBe(false);
    }
  });
});
