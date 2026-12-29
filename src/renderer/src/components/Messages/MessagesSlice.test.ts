// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { AnyAction } from '@reduxjs/toolkit';
import type { Message, PostOneMessageParams } from '@shared/interfaces/Message';
import { describe, expect, it, vi } from 'vitest';

import messagesReducer, {
  fetchMessages,
  generateResponse,
  saveNewMessage,
} from './MessagesSlice';

vi.mock('electron-log/renderer', () => ({ default: { debug: vi.fn() } }));
// it scrolls down, for which there is no page here
vi.mock('lodash.delay', () => ({ default: vi.fn() }));

const message = (id: string): Message => ({ id }) as Message;
const first = { exchangeId: 'first' } as PostOneMessageParams;
const second = { exchangeId: 'second' } as PostOneMessageParams;

type State = ReturnType<typeof messagesReducer>;
const after = (state: State | undefined, actions: AnyAction[]): State =>
  actions.reduce(messagesReducer, state) as State;

/** Something is asked for in the first Exchange, then the second one opens. */
const goneOn = (asks: AnyAction): State =>
  after(undefined, [
    fetchMessages.pending('1', first),
    fetchMessages.fulfilled([message('a')], '1', first),
    asks,
    fetchMessages.pending('2', second),
    fetchMessages.fulfilled([message('b')], '2', second),
  ]);

describe('an answer that arrives in the next Exchange', () => {
  it.each([
    [
      'its messages',
      fetchMessages.pending('3', first),
      fetchMessages.fulfilled([message('a'), message('late')], '3', first),
    ],
    [
      'the stored reply',
      saveNewMessage.pending('3', first),
      saveNewMessage.fulfilled(message('late'), '3', first),
    ],
    [
      'the next Question',
      generateResponse.pending('3', first),
      generateResponse.fulfilled(message('late'), '3', first),
    ],
  ])('%s: is not shown there', (_what, asks, answer) => {
    const waiting = goneOn(asks);
    // a page that asks for messages shows those of its own Exchange
    const isElsewhere = waiting.exchangeId === 'second';
    expect(isElsewhere).toBe(true);
    expect(waiting.status).toEqual(['first']);
    const state = after(waiting, [answer]);
    expect(state.ids).toEqual(['b']);
    // nothing is waited for any more
    expect(state.status).toEqual([]);
  });

  it('does not change what went wrong there', () => {
    const failure = new Error('late');
    const state = after(goneOn(saveNewMessage.pending('3', first)), [
      generateResponse.pending('4', second),
      generateResponse.rejected(new Error('no answer'), '4', second),
      saveNewMessage.rejected(failure, '3', first),
      saveNewMessage.pending('5', first),
    ]);
    expect(state.problems).toEqual({
      second: { kind: 'no-answer', detail: 'no answer' },
    });
  });

  it('is shown in its own Exchange', () => {
    const state = after(undefined, [
      fetchMessages.pending('1', first),
      fetchMessages.fulfilled([message('a')], '1', first),
      saveNewMessage.pending('2', first),
      saveNewMessage.fulfilled(message('reply'), '2', first),
      generateResponse.pending('3', first),
      generateResponse.fulfilled(message('Question'), '3', first),
    ]);
    expect(state.ids).toEqual(['a', 'reply', 'Question']);
    expect(state.status).toEqual([]);
  });
});
