// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { ExchangeResponse } from '@shared/interfaces/Exchange';
import { describe, expect, it, vi } from 'vitest';

import reducer, {
  checkExchangeTriggers,
  fetchExchanges,
} from './ExchangesSlice';

vi.mock('electron-log/renderer', () => ({ default: { debug: vi.fn() } }));
vi.mock('../../services/IpcService', () => ({ IpcService: {} }));

describe('a check of the Triggers', () => {
  it('leaves what it does not read, such as the messages', () => {
    const listed = {
      id: 'an-id',
      completed: false,
      messages: [{ id: 'a-reply' }],
    } as unknown as ExchangeResponse;
    const checked = { id: 'an-id', completed: true } as ExchangeResponse;

    const state = [
      fetchExchanges.fulfilled([listed], '1', { email: '' }),
      checkExchangeTriggers.fulfilled(checked, '2', 'an-id'),
    ].reduce(reducer, undefined);
    expect(state?.entities['an-id']).toEqual({ ...listed, completed: true });
  });
});
