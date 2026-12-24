// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IpcService } from './IpcService';

vi.mock('electron-log/renderer', () => ({ default: { debug: vi.fn() } }));

describe('a page without the bridge to the main process', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('says what is missing', () => {
    // for example a page that is opened in a browser
    vi.stubGlobal('window', {});
    expect(() => IpcService.send('experiment:get:many')).toThrow(
      'The bridge to the main process is missing.',
    );
  });
});
