// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import {
  DELETE_ONE_AUDIO_CHANNEL,
  GET_MANY_SETTINGS_CHANNEL,
  LANGUAGE_CHANGED_CHANNEL,
  MESSAGES_CHANGED_CHANNEL,
  UPDATES_CHANGED_CHANNEL,
  VOICE_MODEL_PROGRESS_CHANNEL,
  VOICE_STATUS_CHANNEL,
} from './channels';
import { EVENT_CHANNELS, REQUEST_CHANNELS, canListen, canSend } from './ipc';

describe('the channels the interface may use', () => {
  it('sends requests on the channels of channels.ts', () => {
    expect(canSend(GET_MANY_SETTINGS_CHANNEL)).toBe(true);
    expect(canSend(VOICE_STATUS_CHANNEL)).toBe(true);
    expect(canSend(DELETE_ONE_AUDIO_CHANNEL)).toBe(true);
    expect(REQUEST_CHANNELS.size).toBeGreaterThan(60);
  });

  it('sends nothing on event channels or unknown channels', () => {
    for (const channel of EVENT_CHANNELS) {
      expect(canSend(channel)).toBe(false);
    }
    // the file channels of i18next-electron-fs-backend, and Electron's own
    for (const channel of [
      'ReadFile-Request',
      'WriteFile-Request',
      'ELECTRON_BROWSER_REQUIRE',
      '',
      `${GET_MANY_SETTINGS_CHANNEL}:response:1`,
    ]) {
      expect(canSend(channel)).toBe(false);
    }
    expect(canSend(undefined)).toBe(false);
    expect(canSend({ toString: () => GET_MANY_SETTINGS_CHANNEL })).toBe(false);
  });

  it('listens to the replies to requests', () => {
    expect(
      canListen(`${GET_MANY_SETTINGS_CHANNEL}:response:1718000000000`),
    ).toBe(true);
    expect(canListen(`${DELETE_ONE_AUDIO_CHANNEL}:response`)).toBe(true);
  });

  it('listens to the events of the main process', () => {
    expect(canListen(LANGUAGE_CHANGED_CHANNEL)).toBe(true);
    expect(canListen(MESSAGES_CHANGED_CHANNEL)).toBe(true);
    expect(canListen(UPDATES_CHANGED_CHANNEL)).toBe(true);
    expect(canListen(VOICE_MODEL_PROGRESS_CHANNEL)).toBe(true);
  });

  it('listens to nothing else', () => {
    for (const channel of [
      GET_MANY_SETTINGS_CHANNEL,
      'ReadFile-Response',
      'unknown:response:1',
      `${GET_MANY_SETTINGS_CHANNEL}:response:x`,
      `${GET_MANY_SETTINGS_CHANNEL}:responses`,
      `prefix ${GET_MANY_SETTINGS_CHANNEL}:response`,
    ]) {
      expect(canListen(channel)).toBe(false);
    }
    expect(canListen(null)).toBe(false);
  });
});
