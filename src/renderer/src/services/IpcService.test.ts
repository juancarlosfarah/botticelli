// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';

import { POST_MESSAGE_CHANNEL } from '../../../shared/channels';
import { canListen } from '../../../shared/ipc';
import { IpcService, nextRequestNumber } from './IpcService';

vi.mock('electron-log/renderer', () => ({ default: { debug: vi.fn() } }));

type Listener = (response: unknown) => void;

interface FakeBridge {
  sent: string[];
  reply(channel: string, response: unknown): void;
  ipcRenderer: {
    once(channel: string, listener: Listener): void;
    send(channel: string, request: { responseChannel: string }): void;
  };
}

// the preload's bridge, as far as IpcService uses it, and the main process's
// replies
const fakeBridge = (): FakeBridge => {
  const listeners = new Map<string, Listener[]>();
  const sent: string[] = [];
  return {
    sent,
    reply(channel: string, response: unknown): void {
      const waiting = listeners.get(channel) ?? [];
      listeners.delete(channel);
      waiting.forEach((listener) => listener(response));
    },
    ipcRenderer: {
      once(channel: string, listener: Listener): void {
        listeners.set(channel, [...(listeners.get(channel) ?? []), listener]);
      },
      send(_channel: string, request: { responseChannel: string }): void {
        sent.push(request.responseChannel);
      },
    },
  };
};

describe('IpcService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('gives two requests made in the same millisecond their own reply', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 1));
    const bridge = fakeBridge();
    vi.stubGlobal('window', { electron: { ipcRenderer: bridge.ipcRenderer } });

    const first = IpcService.send(POST_MESSAGE_CHANNEL, {
      params: { exchangeId: 'a' },
    });
    const second = IpcService.send(POST_MESSAGE_CHANNEL, {
      params: { exchangeId: 'a' },
    });

    const [firstChannel, secondChannel] = bridge.sent;
    expect(firstChannel).not.toBe(secondChannel);
    // the preload lets the page listen on both
    expect(canListen(firstChannel)).toBe(true);
    expect(canListen(secondChannel)).toBe(true);

    bridge.reply(secondChannel, { id: 'second' });
    bridge.reply(firstChannel, { id: 'first' });
    await expect(first).resolves.toEqual({ id: 'first' });
    await expect(second).resolves.toEqual({ id: 'second' });
  });

  it('numbers requests by their time, counting up within a millisecond', () => {
    const now = Date.UTC(2027, 0, 1);
    vi.spyOn(Date, 'now').mockReturnValue(now);
    expect(nextRequestNumber()).toBe(now);
    expect(nextRequestNumber()).toBe(now + 1);
    vi.spyOn(Date, 'now').mockReturnValue(now + 1000);
    expect(nextRequestNumber()).toBe(now + 1000);
  });
});
