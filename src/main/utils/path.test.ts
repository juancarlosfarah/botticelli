// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest';

import { isFileId } from './path';

vi.mock('electron', () => ({ app: {} }));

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
