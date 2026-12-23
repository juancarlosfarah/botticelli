// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import * as channels from './channels';

/**
 * Channels on which the main process sends events to the interface without
 * being asked.
 */
export const EVENT_CHANNELS: ReadonlySet<string> = new Set([
  channels.LANGUAGE_CHANGED_CHANNEL,
  channels.MESSAGES_CHANGED_CHANNEL,
  channels.UPDATES_CHANGED_CHANNEL,
  channels.VOICE_MODEL_PROGRESS_CHANNEL,
]);

/**
 * Channels on which the interface may send requests to the main process:
 * every other channel in `channels.ts`.
 */
export const REQUEST_CHANNELS: ReadonlySet<string> = new Set(
  (Object.values(channels) as unknown[]).filter(
    (value): value is string =>
      typeof value === 'string' && !EVENT_CHANNELS.has(value),
  ),
);

// a reply comes on `<request channel>:response`, optionally followed by the
// number IpcService gives each request, to tell replies apart
const RESPONSE_CHANNEL = /^(.+):response(?::\d+)?$/;

/** The answer to a request that the main process could not carry out. */
export type RequestFailure = { requestFailed: string };

export const isRequestFailure = (answer: unknown): answer is RequestFailure =>
  typeof answer === 'object' && answer !== null && 'requestFailed' in answer;

/** Whether the interface may send a request on `channel`. */
export const canSend = (channel: unknown): boolean =>
  typeof channel === 'string' && REQUEST_CHANNELS.has(channel);

/**
 * Whether the interface may listen on `channel`: an event channel, or the
 * reply channel of a request channel.
 */
export const canListen = (channel: unknown): boolean => {
  if (typeof channel !== 'string') {
    return false;
  }
  if (EVENT_CHANNELS.has(channel)) {
    return true;
  }
  const match = RESPONSE_CHANNEL.exec(channel);
  return match !== null && REQUEST_CHANNELS.has(match[1]);
};
