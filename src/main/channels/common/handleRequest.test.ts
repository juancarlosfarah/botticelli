// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { IpcMainEvent } from 'electron';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { IpcChannel } from '../../interfaces/IpcChannel';
import { handleRequest } from './handleRequest';

const mocks = vi.hoisted(() => ({ log: { error: vi.fn() } }));
vi.mock('electron-log/main', () => ({ default: mocks.log }));

const CHANNEL = 'a:channel';
const SECRET = 'sk-test-0123456789abcdef';

const failing = (error: unknown): IpcChannel => ({
  getName: () => CHANNEL,
  handle: (): void => {
    throw error;
  },
});

/** Hands a request to a channel, and returns what the interface hears of it. */
async function answersOf(
  channel: IpcChannel,
  {
    responseChannel,
    isDestroyed = false,
  }: {
    responseChannel?: string;
    isDestroyed?: boolean;
  } = {},
): Promise<unknown[][]> {
  const send = vi.fn();
  const event = { sender: { send, isDestroyed: () => isDestroyed } };
  await handleRequest(channel, event as unknown as IpcMainEvent, {
    responseChannel,
    params: { id: 'one' },
  });
  return send.mock.calls;
}

describe('handleRequest', () => {
  beforeEach(() => mocks.log.error.mockClear());

  it('lets the channel answer', async () => {
    const channel: IpcChannel = {
      getName: () => CHANNEL,
      handle: async (event, { responseChannel, params }) =>
        event.sender.send(String(responseChannel), params),
    };
    expect(await answersOf(channel, { responseChannel: 'reply' })).toEqual([
      ['reply', { id: 'one' }],
    ]);
    // a request that names no channel for the answer gets it here
    expect(await answersOf(channel)).toEqual([
      [`${CHANNEL}:response`, { id: 'one' }],
    ]);
    // and so does one that says nothing at all
    const send = vi.fn();
    const event = { sender: { send } } as unknown as IpcMainEvent;
    await handleRequest(channel, event);
    expect(send.mock.calls).toEqual([[`${CHANNEL}:response`, undefined]]);
    expect(mocks.log.error).not.toHaveBeenCalled();
  });

  it('answers with the reason if the channel fails, now or later', async () => {
    const reason = new Error('The disk is full.');
    const later: IpcChannel = {
      getName: () => CHANNEL,
      handle: () => Promise.reject(reason),
    };
    for (const channel of [failing(reason), later]) {
      expect(await answersOf(channel, { responseChannel: 'reply' })).toEqual([
        ['reply', { requestFailed: 'The disk is full.' }],
      ]);
    }
    expect(mocks.log.error.mock.calls).toEqual(
      Array(2).fill(['[ipc] a:channel failed: The disk is full.']),
    );
  });

  it('neither logs nor answers what was to be stored, or a key', async () => {
    const error = Object.assign(new Error(`Wrong key: ${SECRET}`), {
      parameters: ['what a participant wrote'],
    });
    const answers = await answersOf(failing(error));
    const written = JSON.stringify([answers, mocks.log.error.mock.calls]);
    expect(written).toContain('Wrong key: [redacted]');
    expect(written).not.toContain(SECRET);
    expect(written).not.toContain('what a participant wrote');
    // what is thrown need not be an error
    expect(await answersOf(failing('no reason'))).toEqual([
      [`${CHANNEL}:response`, { requestFailed: 'no reason' }],
    ]);
  });

  it('says nothing if the window is gone', async () => {
    const error = new TypeError('Object has been destroyed');
    expect(await answersOf(failing(error), { isDestroyed: true })).toEqual([]);
    expect(mocks.log.error).toHaveBeenCalledTimes(1);
  });
});
